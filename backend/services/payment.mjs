import { appendFile, mkdir } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { config } from '../config.mjs'
import { query, queryOne, execute, withTransaction, queryOneConn } from '../db.mjs'
import { findUser, updateUser } from './users.mjs'
import { recalcVipLevel, applyUpgradeBonus } from './vip.mjs'
import { onUserRecharge } from './referral.mjs'
import { getPaymentSettings, toPublicDepositConfig, resolveCnyPerUsdt, resolveMerchantPayAmount, resolveMerchantMethodCode, isMerchantChannelReady, isQrChannelReady } from './paymentSettings.mjs'
import { creditMainWithConn } from './wallet.mjs'
import { createGlobalPayOrder, queryGlobalPayOrder, verifyGlobalPayNotify, parseNotifyContent } from './globalPay.mjs'

const GLOBALPAY_NOTIFY_LOG = join(dirname(fileURLToPath(import.meta.url)), '../logs/globalpay-notify.log')

export async function logGlobalPayCallback(entry = {}) {
  const row = {
    time: new Date().toISOString(),
    result: entry.ok ? 'SUCCESS' : 'FAIL',
    ...entry,
  }
  const line = `${row.time} ${row.result} ${JSON.stringify(row)}\n`
  console.info('[globalpay-notify]', row.result, {
    source: row.source,
    reason: row.reason || '',
    orderId: row.orderId || row.merchantTradeNo || '',
    platformTradeNo: row.platformTradeNo || '',
    orderStatus: row.orderStatus,
    duplicate: row.duplicate || false,
  })
  try {
    await mkdir(dirname(GLOBALPAY_NOTIFY_LOG), { recursive: true })
    await appendFile(GLOBALPAY_NOTIFY_LOG, line)
  } catch (err) {
    console.warn('[globalpay-notify] write-log', err?.message || err)
  }
}

function parseNotifyPayload(raw) {
  if (!raw) return null
  if (typeof raw === 'object') return raw
  try {
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? parsed : null
  } catch {
    return null
  }
}

function pickNotifyRecord(body = {}) {
  const text = (value) => {
    if (value == null || value === '') return ''
    return String(value)
  }
  const unix = (value) => {
    const n = Number(value)
    return Number.isFinite(n) && n > 0 ? n : 0
  }
  return {
    platformOrderNo: text(body.platformOrderNo || body.platformTradeNo),
    merchantOrderNo: text(body.merchantOrderNo || body.merchantTradeNo || body.out_trade_no),
    orderAmount: text(body.orderAmount ?? body.orderMoney),
    orderFee: text(body.orderFee),
    orderStatus: body.orderStatus ?? body.order_status ?? '',
    payTime: unix(body.payTime),
    createTime: unix(body.createTime),
  }
}

let notifySchemaReady = false

export async function ensureDepositNotifySchema() {
  if (notifySchemaReady) return
  const add = async (column, ddl) => {
    try {
      await query(`SELECT ${column} FROM deposit_orders LIMIT 1`)
    } catch {
      await execute(ddl)
    }
  }
  await add('notify_payload', 'ALTER TABLE deposit_orders ADD COLUMN notify_payload JSON NULL')
  await add('notify_at', 'ALTER TABLE deposit_orders ADD COLUMN notify_at DATETIME NULL')
  notifySchemaReady = true
}

async function saveDepositNotifyRecord(orderId, record) {
  if (!orderId || !record) return
  await ensureDepositNotifySchema()
  const payload = JSON.stringify(record)
  await execute(
    'UPDATE deposit_orders SET notify_payload = ?, notify_at = NOW() WHERE id = ?',
    [payload, Number(orderId)],
  )
  const platformNo = String(record.platformOrderNo || '').slice(0, 64)
  if (platformNo) {
    await execute(
      `UPDATE deposit_orders
          SET pay_address = ?
        WHERE id = ? AND (pay_address IS NULL OR pay_address = '' OR pay_address LIKE 'ORDER-%')`,
      [platformNo, Number(orderId)],
    )
  }
}

function rowToOrder(row) {
  if (!row) return null
  const payCurrency = row.pay_currency
  const payNetwork = row.pay_network
  let payMethod = 'usdt'
  let cnyChannel = ''
  if (payCurrency === 'CNY') {
    payMethod = payNetwork === 'MERCHANT' ? 'cny_merchant' : 'cny_qrcode'
    if (payNetwork === 'WECHAT' || payNetwork === 'ALIPAY') cnyChannel = payNetwork.toLowerCase()
  }
  return {
    id: Number(row.id),
    userId: Number(row.user_id),
    amountBrl: Number(row.amount_brl),
    giftBrl: Number(row.gift_brl),
    payAmount: Number(row.pay_amount),
    payCurrency: row.pay_currency,
    payNetwork: row.pay_network,
    payAddress: row.pay_address,
    payMethod,
    cnyChannel,
    status: row.status,
    txHash: row.tx_hash,
    createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
    expiresAt: Number(row.expires_at),
    completedAt: row.completed_at,
    notify: parseNotifyPayload(row.notify_payload),
    notifyAt: row.notify_at instanceof Date
      ? row.notify_at.toISOString()
      : (row.notify_at || ''),
  }
}

function rowToTx(row) {
  return {
    id: Number(row.id),
    userId: Number(row.user_id),
    orderId: row.order_id ? Number(row.order_id) : null,
    type: row.type,
    amount: Number(row.amount),
    fee: Number(row.fee || 0),
    netBrl: Number(row.net_brl || 0),
    payAmount: Number(row.pay_amount || 0),
    payCurrency: row.pay_currency || 'USDT',
    payNetwork: row.pay_network || 'TRC20',
    toAddress: row.to_address || '',
    txHash: row.tx_hash || '',
    status: row.status,
    createdAt: row.created_at,
  }
}

/** 链上转账金额：在 USDT 本金上加订单尾数，便于唯一匹配到账 */
export function calcPayAmountUsdt(usdtAmount, orderId) {
  const base = Number(usdtAmount) || 0
  const suffix = (Number(orderId) % 9999) / 100000
  return Math.round((base + suffix) * 1000000) / 1000000
}

function digitsOnly(value) {
  return String(value || '').replace(/\D/g, '')
}

function resolvePayinPayer(user = {}) {
  const mobile = digitsOnly(user.phone || user.payerPhone || '')
  const first = String(user.payerFirstName || '').trim()
  const last = String(user.payerLastName || '').trim()
  if (first && last) return { mobile, firstName: first, lastName: last }
  const uname = String(user.username || '').trim()
  const parts = uname.split(/[\s._-]+/).filter((part) => /[A-Za-z\u00C0-\u024F]/.test(part))
  if (parts.length >= 2) {
    return {
      mobile,
      firstName: parts[0].slice(0, 64),
      lastName: parts.slice(1).join(' ').slice(0, 64),
    }
  }
  const single = (parts[0] || 'Player').slice(0, 64)
  return { mobile, firstName: single, lastName: 'Hero' }
}

// 创建存款订单（amount 为 USDT 到账本金，数据库字段 amount_brl 为历史命名）
export async function createDepositOrder(userId, usdtAmount, gift = 0, options = {}) {
  const settings = await getPaymentSettings()
  const cnyPerUsdt = await resolveCnyPerUsdt()
  const payMethod = String(options.payMethod || 'usdt').toLowerCase()
  const cnyChannel = String(options.cnyChannel || 'wechat').toLowerCase()

  const orderId = Date.now()
  const expiresAt = Date.now() + config.payment.orderExpireMinutes * 60 * 1000
  const createdAt = new Date()

  let payAmount
  let payCurrency
  let payNetwork
  let payAddress
  let qrImages = null
  let paymentUrl = null
  let manualReview = false

  if (payMethod === 'cny' || payMethod === 'cny_qrcode' || payMethod === 'cny_merchant') {
    if (!settings.cny.enabled) throw new Error('人民币充值暂未开放')
    if (payMethod === 'cny_merchant') {
      if (!isMerchantChannelReady(settings)) {
        throw new Error('商户通道未配置完成，请使用扫码支付或联系客服')
      }
      const paid = await resolveMerchantPayAmount(usdtAmount, settings, options.methodCode)
      payCurrency = paid.currency === 'USD' ? 'USD' : paid.currency
      payNetwork = 'MERCHANT'
      payAmount = paid.amount
      payAddress = `ORDER-${orderId}`
      manualReview = false
    } else {
      const channel = cnyChannel === 'alipay' ? 'alipay' : 'wechat'
      const qr = settings.cny.qrcode[channel]
      if (!isQrChannelReady(qr, settings.cny.qrcode.enabled)) {
        throw new Error(channel === 'alipay' ? '支付宝充值暂未开放' : '微信充值暂未开放')
      }
      payCurrency = 'CNY'
      payNetwork = channel === 'alipay' ? 'ALIPAY' : 'WECHAT'
      payAmount = Math.round(usdtAmount * cnyPerUsdt * 100) / 100
      payAddress = `ORDER-${orderId}`
      qrImages = {
        [channel]: qr,
        wechat: settings.cny.qrcode.wechat,
        alipay: settings.cny.qrcode.alipay,
      }
      manualReview = true
    }
  } else {
    if (!settings.usdt.enabled) throw new Error('USDT 充值暂未开放')
    payAmount = calcPayAmountUsdt(usdtAmount, orderId)
    payCurrency = config.payment.currency
    payNetwork = config.payment.network
    payAddress = config.payment.address
  }

  await execute(
    `INSERT INTO deposit_orders (
      id, user_id, amount_brl, gift_brl, pay_amount, pay_currency, pay_network,
      pay_address, status, created_at, expires_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)`,
    [
      orderId,
      userId,
      usdtAmount,
      gift,
      payAmount,
      payCurrency,
      payNetwork,
      payAddress,
      createdAt,
      expiresAt,
    ],
  )

  if (payNetwork === 'MERCHANT') {
    const user = await findUser(userId)
    const payer = resolvePayinPayer(user || {})
    if (payer.mobile.length < 8) {
      await execute("UPDATE deposit_orders SET status = 'expired' WHERE id = ? AND status = 'pending'", [orderId])
      throw new Error('请先绑定手机号后再使用商户通道充值')
    }
    try {
      const methodCode = resolveMerchantMethodCode(settings, options.methodCode)
      if (!methodCode) {
        throw new Error('商户通道未配置支付方式')
      }
      const created = await createGlobalPayOrder({
        apiUrl: settings.cny.merchant.apiUrl,
        merchantId: settings.cny.merchant.merchantId,
        secretKey: settings.cny.merchant.secretKey,
        privateKey: settings.cny.merchant.privateKey,
        methodCode,
        merchantTradeNo: String(orderId),
        amount: payAmount.toFixed(2),
        notifyUrl: options.notifyUrl,
        clientIp: options.clientIp,
        userUniqueId: String(userId),
        userMobileNumber: payer.mobile,
        identityNo: user?.payerCPF || '',
        firstName: payer.firstName,
        lastName: payer.lastName,
        userEmail: user?.payerEmail || '',
        language: options.language || 'en-US',
      })
      paymentUrl = created.payUrl || null
      const platformNo = String(created.platformTradeNo || '').slice(0, 64)
      if (platformNo) {
        payAddress = platformNo
        await execute('UPDATE deposit_orders SET pay_address = ? WHERE id = ?', [platformNo, orderId])
      }
    } catch (err) {
      await execute("UPDATE deposit_orders SET status = 'expired' WHERE id = ? AND status = 'pending'", [orderId])
      throw err
    }
  }

  return {
    id: orderId,
    userId,
    amountBrl: usdtAmount,
    giftBrl: gift,
    payAmount,
    payCurrency,
    payNetwork,
    payAddress,
    payMethod: payCurrency === 'CNY'
      ? (payNetwork === 'MERCHANT' ? 'cny_merchant' : 'cny_qrcode')
      : 'usdt',
    cnyChannel: payNetwork === 'WECHAT' ? 'wechat' : payNetwork === 'ALIPAY' ? 'alipay' : '',
    status: 'pending',
    txHash: null,
    createdAt: createdAt.toISOString(),
    expiresAt,
    qrImages,
    paymentUrl,
    manualReview,
    cnyPerUsdt,
  }
}

function ymdStamp(raw, end = false) {
  const s = String(raw || '').slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return ''
  return end ? `${s} 23:59:59` : `${s} 00:00:00`
}

function applyDepositFilters(sql, params, {
  status, userId, userIds, username, from, to,
} = {}) {
  if (status) {
    sql += ' AND d.status = ?'
    params.push(status)
  }
  if (userId) {
    sql += ' AND d.user_id = ?'
    params.push(Number(userId))
  }
  const idList = Array.isArray(userIds)
    ? [...new Set(userIds.map((id) => Number(id)).filter((id) => id > 0))]
    : []
  if (idList.length) {
    sql += ` AND d.user_id IN (${idList.map(() => '?').join(',')})`
    params.push(...idList)
  }
  if (username) {
    sql += ' AND u.username LIKE ?'
    params.push(`%${username}%`)
  }
  const start = ymdStamp(from)
  const end = ymdStamp(to, true)
  if (start) {
    sql += ' AND d.created_at >= ?'
    params.push(start)
  }
  if (end) {
    sql += ' AND d.created_at <= ?'
    params.push(end)
  }
  return sql
}

// 列出存款订单（后台）
export async function listDepositOrders({
  status, userId, userIds, username, from, to, limit = 100, offset = 0,
} = {}) {
  let sql = `
    SELECT d.*, u.username
    FROM deposit_orders d
    LEFT JOIN users u ON u.id = d.user_id
    WHERE 1=1
  `
  const params = []
  sql = applyDepositFilters(sql, params, { status, userId, userIds, username, from, to })
  const lim = Math.max(1, Math.min(Number(limit) || 100, 500))
  const off = Math.max(0, Number(offset) || 0)
  sql += ` ORDER BY d.created_at DESC LIMIT ${lim} OFFSET ${off}`
  const rows = await query(sql, params)
  return rows.map((row) => ({
    ...rowToOrder(row),
    username: row.username || '',
  }))
}

// 统计存款订单数量（后台）
export async function countDepositOrders({
  status, userId, userIds, username, from, to,
} = {}) {
  let sql = `
    SELECT COUNT(*) AS cnt
    FROM deposit_orders d
    LEFT JOIN users u ON u.id = d.user_id
    WHERE 1=1
  `
  const params = []
  sql = applyDepositFilters(sql, params, { status, userId, userIds, username, from, to })
  const row = await queryOne(sql, params)
  return Number(row?.cnt || 0)
}

// 获取存款订单
export async function getDepositOrder(orderId, userId) {
  const row = await queryOne('SELECT * FROM deposit_orders WHERE id = ?', [Number(orderId)])
  const order = rowToOrder(row)
  if (!order) return null
  if (userId && order.userId !== userId) return null
  return order
}

export async function rejectDepositOrder(orderId, reason = '') {
  const note = String(reason || '未到账').trim().slice(0, 100)
  const result = await execute(
    `UPDATE deposit_orders
     SET status = 'rejected', tx_hash = ?, completed_at = NOW()
     WHERE id = ? AND status = 'pending'`,
    [`reject:${note}`, Number(orderId)],
  )
  return { ok: (result?.affectedRows || 0) > 0 }
}

// 过期过期订单
export async function expireStaleOrders() {
  const now = Date.now()
  await execute(
    "UPDATE deposit_orders SET status = 'expired' WHERE status = 'pending' AND expires_at < ?",
    [now],
  )
}

// 完成存款订单
export async function completeDepositOrder(order, txHash, { allowExpired = false } = {}) {
  const existing = await queryOne('SELECT tx_hash FROM processed_txs WHERE tx_hash = ?', [txHash])
  if (existing) return { ok: false, reason: 'duplicate' }

  const user = await findUser(order.userId)
  if (!user) return { ok: false, reason: 'user' }

  let credit = 0
  let amountBrl = 0

  try {
    const txResult = await withTransaction(async (conn) => {
      const row = await queryOneConn(
        conn,
        `SELECT * FROM deposit_orders WHERE id = ? AND status IN (${allowExpired ? "'pending','expired'" : "'pending'"}) FOR UPDATE`,
        [order.id],
      )
      if (!row) return { ok: false, reason: 'invalid' }

      const dupTx = await queryOneConn(conn, 'SELECT tx_hash FROM processed_txs WHERE tx_hash = ?', [txHash])
      if (dupTx) return { ok: false, reason: 'duplicate' }

      credit = Number(row.amount_brl) + Number(row.gift_brl || 0)
      amountBrl = Number(row.amount_brl)
      const giftBrl = Number(row.gift_brl || 0)

      await creditMainWithConn(conn, order.userId, credit, {
        uniqueId: `deposit:${txHash}`,
        orderNo: order.id,
        remark: giftBrl > 0
          ? `充值到账 本金${amountBrl}+赠送${giftBrl}`
          : '充值到账',
        giftAmount: giftBrl,
      })

      await conn.execute(
        `UPDATE deposit_orders SET status = 'completed', tx_hash = ?, completed_at = NOW() WHERE id = ?`,
        [txHash, order.id],
      )
      await conn.execute('INSERT INTO processed_txs (tx_hash) VALUES (?)', [txHash])
      await conn.execute(
        'UPDATE users SET total_recharge = total_recharge + ? WHERE id = ?',
        [amountBrl, order.userId],
      )

      const txId = Date.now()
      await conn.execute(
        `INSERT INTO transactions (
          id, user_id, order_id, type, amount, pay_amount, pay_currency, tx_hash, status, created_at
        ) VALUES (?, ?, ?, 'deposit', ?, ?, ?, ?, 'completed', ?)`,
        [
          txId,
          order.userId,
          order.id,
          credit,
          Number(row.pay_amount),
          row.pay_currency,
          txHash,
          new Date().toLocaleString('zh-CN'),
        ],
      )

      return { ok: true }
    })

    if (!txResult.ok) return txResult
  } catch (err) {
    if (err?.code === 'ER_DUP_ENTRY') return { ok: false, reason: 'duplicate' }
    throw err
  }

  let updated = await findUser(order.userId)
  updated = await recalcVipLevel(updated)
  updated = await applyUpgradeBonus(updated)
  await onUserRecharge(order.userId, amountBrl, order.id)

  return { ok: true, user: updated, credit }
}

// 获取支付信息
export async function getPaymentInfo() {
  const settings = await getPaymentSettings()
  const base = {
    address: config.payment.address,
    network: config.payment.network,
    currency: config.payment.currency,
    brlPerUsdt: config.payment.brlPerUsdt,
    minDepositBrl: config.payment.minDepositBrl,
    minWithdrawBrl: config.payment.minWithdrawBrl,
    orderExpireMinutes: config.payment.orderExpireMinutes,
  }
  return {
    ...base,
    deposit: await toPublicDepositConfig(settings, base),
  }
}

// 匹配待处理的存款订单
export async function matchPendingOrder(usdtAmount) {
  await expireStaleOrders()
  const rows = await query(
    "SELECT * FROM deposit_orders WHERE status = 'pending' ORDER BY id ASC",
  )
  const tolerance = 0.000001
  const candidates = rows
    .map(rowToOrder)
    .filter((o) => Math.abs(o.payAmount - usdtAmount) < tolerance)
  return candidates[0] || null
}

// 获取交易记录
export async function getTransactions(userId) {
  const sql = userId
    ? 'SELECT * FROM transactions WHERE user_id = ? ORDER BY id DESC'
    : 'SELECT * FROM transactions ORDER BY id DESC'
  const rows = await query(sql, userId ? [userId] : [])
  return rows.map(rowToTx)
}

// 插入交易记录
export async function insertTransaction(tx) {
  await execute(
    `INSERT INTO transactions (
      id, user_id, order_id, type, amount, fee, net_brl, pay_amount,
      pay_currency, pay_network, to_address, status, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      tx.id,
      tx.userId,
      tx.orderId || null,
      tx.type,
      tx.amount,
      tx.fee || 0,
      tx.netBrl || 0,
      tx.payAmount || 0,
      tx.payCurrency || 'USDT',
      tx.payNetwork || 'TRC20',
      tx.toAddress || '',
      tx.status,
      tx.createdAt,
    ],
  )
}

// 更新交易记录 by 订单ID
export async function updateTransactionByOrder(orderId, type, patch) {
  const fields = []
  const values = []
  if (patch.status !== undefined) {
    fields.push('status = ?')
    values.push(patch.status)
  }
  if (patch.txHash !== undefined) {
    fields.push('tx_hash = ?')
    values.push(patch.txHash)
  }
  if (!fields.length) return
  values.push(orderId, type)
  await execute(
    `UPDATE transactions SET ${fields.join(', ')} WHERE order_id = ? AND type = ?`,
    values,
  )
}

// 查找交易记录 by ID
export async function findTransactionById(txId) {
  const row = await queryOne('SELECT * FROM transactions WHERE id = ?', [Number(txId)])
  return row ? rowToTx(row) : null
}

function flattenNotifyBody(raw = {}) {
  return parseNotifyContent(raw)
}

function pickNotifyOrderId(body = {}) {
  const candidates = [
    body.out_trade_no,
    body.merchantTradeNo,
    body.merchantOrderNo,
    body.merchant_trade_no,
    body.merchant_order_no,
    body.orderId,
    body.order_id,
  ]
  for (const raw of candidates) {
    const n = Number(raw)
    if (Number.isFinite(n) && n > 0) return n
  }
  return 0
}

function pickNotifyTradeNo(body = {}) {
  return String(
    body.trade_no
    || body.platformTradeNo
    || body.platformOrderNo
    || body.platform_trade_no
    || body.platform_order_no
    || body.third_trade_utr
    || '',
  ).trim()
}

function pickNotifyStatusRaw(body = {}) {
  return body.order_status ?? body.orderStatus ?? body.status ?? body.payStatus ?? body.pay_status
}

function isPaidNotifyStatus(raw) {
  return Number(raw) === 10
}

async function findDepositOrderFromNotify(body = {}) {
  const orderId = pickNotifyOrderId(body)
  if (orderId) {
    const order = await getDepositOrder(orderId)
    if (order) return order
  }
  const tradeNo = pickNotifyTradeNo(body)
  if (!tradeNo) return null
  const row = await queryOne(
    'SELECT * FROM deposit_orders WHERE pay_address = ? ORDER BY id DESC LIMIT 1',
    [tradeNo],
  )
  return rowToOrder(row)
}

export function summarizeGlobalPayNotify(body = {}) {
  const flat = flattenNotifyBody(body)
  const record = pickNotifyRecord(flat)
  return {
    keys: Object.keys(flat).filter((k) => k !== 'sign' && k !== 'sign_type'),
    uid: flat.uid,
    ...record,
    merchantTradeNo: record.merchantOrderNo,
    platformTradeNo: record.platformOrderNo,
  }
}

/** GlobalPay 代收异步回调。成功需对通道返回 success。 */
export async function handleGlobalPayNotify(body = {}, options = {}) {
  const summary = summarizeGlobalPayNotify(body)
  const done = async (extra) => {
    await logGlobalPayCallback({
      source: 'notify',
      ...summary,
      orderId: extra.orderId || Number(summary.merchantTradeNo) || '',
      ...extra,
    })
    return extra
  }

  const settings = await getPaymentSettings()
  const merchant = settings.cny?.merchant || {}
  const platformKey = String(merchant.platformPublicKey || '').trim()
  const envelope = body && typeof body === 'object' && !Array.isArray(body) ? body : {}
  const rawText = String(options.rawBody || '')
  const signed = platformKey ? verifyGlobalPayNotify(envelope, platformKey, rawText) : false
  const flat = flattenNotifyBody(envelope)
  const record = pickNotifyRecord(flat)
  const order = await findDepositOrderFromNotify(flat)
  if (order) {
    await saveDepositNotifyRecord(order.id, record)
  }

  if (!platformKey) return done({ ok: false, reason: 'unconfigured', orderId: order?.id })
  if (!signed) {
    console.warn('[globalpay-notify] sign-mismatch', {
      keys: Object.keys(envelope).filter((k) => k !== 'sign' && k !== 'sign_str'),
      hasContent: envelope.content != null,
      contentType: typeof envelope.content,
      rawLen: rawText.length,
      method: envelope.method || '',
    })
    return done({ ok: false, reason: 'sign', orderId: order?.id })
  }

  if (!order) return done({ ok: false, reason: 'missing' })

  const statusRaw = pickNotifyStatusRaw(flat)
  if (!isPaidNotifyStatus(statusRaw)) {
    if (order.status === 'completed') {
      return done({ ok: true, reason: 'duplicate', duplicate: true, orderId: order.id })
    }
    return done({ ok: false, reason: `status:${statusRaw ?? 'empty'}`, orderId: order.id })
  }

  if (order.status === 'completed') {
    return done({ ok: true, reason: 'duplicate', duplicate: true, orderId: order.id })
  }

  const tradeNo = pickNotifyTradeNo(flat) || String(order.payAddress || order.id)
  const txHash = `gp:${tradeNo}`.slice(0, 128)
  const result = await completeDepositOrder(order, txHash, { allowExpired: true })
  if (result.ok || result.reason === 'duplicate') {
    return done({
      ok: true,
      reason: result.reason === 'duplicate' ? 'duplicate' : 'credited',
      duplicate: result.reason === 'duplicate',
      orderId: order.id,
    })
  }
  return done({ ok: false, reason: result.reason || 'credit', orderId: order.id })
}

export async function settleMerchantDepositFromQuery(order) {
  if (!order || order.payNetwork !== 'MERCHANT') return { ok: false, reason: 'skip' }
  if (order.status === 'completed') return { ok: true, duplicate: true }
  if (order.status !== 'pending' && order.status !== 'expired') return { ok: false, reason: 'skip' }
  const settings = await getPaymentSettings()
  const merchant = settings.cny?.merchant || {}
  if (!isMerchantChannelReady(settings)) return { ok: false, reason: 'unconfigured' }
  const queried = await queryGlobalPayOrder({
    apiUrl: merchant.apiUrl,
    merchantId: merchant.merchantId,
    secretKey: merchant.secretKey,
    privateKey: merchant.privateKey,
    methodCode: merchant.methodCode,
    merchantTradeNo: String(order.id),
    platformTradeNo: order.payAddress && !String(order.payAddress).startsWith('http')
      ? String(order.payAddress)
      : '',
  })
  if (!isPaidNotifyStatus(queried.orderStatus)) {
    await logGlobalPayCallback({
      source: 'query',
      ok: false,
      reason: `status:${queried.orderStatus}`,
      orderId: order.id,
      merchantTradeNo: String(order.id),
      platformTradeNo: queried.platformTradeNo || '',
      orderStatus: queried.orderStatus,
    })
    return { ok: false, reason: `status:${queried.orderStatus}` }
  }
  const tradeNo = queried.platformTradeNo || String(order.payAddress || order.id)
  const txHash = `gp:${tradeNo}`.slice(0, 128)
  const result = await completeDepositOrder(order, txHash, { allowExpired: true })
  const settled = result.ok || result.reason === 'duplicate'
  await logGlobalPayCallback({
    source: 'query',
    ok: settled,
    reason: settled ? (result.reason === 'duplicate' ? 'duplicate' : 'credited') : (result.reason || 'credit'),
    duplicate: result.reason === 'duplicate',
    orderId: order.id,
    merchantTradeNo: String(order.id),
    platformTradeNo: queried.platformTradeNo || '',
    orderStatus: queried.orderStatus,
  })
  if (settled) return { ok: true, queried }
  return { ok: false, reason: result.reason || 'credit', queried }
}
