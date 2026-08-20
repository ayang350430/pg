import { query, queryOne, execute } from '../db.mjs'
import { updateTransactionByOrder } from './payment.mjs'
import { refundWithdraw, WalletError } from './wallet.mjs'

// 将数据库行转换为提现订单对象
function rowToOrder(row) {
  if (!row) return null
  return {
    id: Number(row.id),
    userId: Number(row.user_id),
    amountBrl: Number(row.amount_brl),
    feeBrl: Number(row.fee_brl),
    netBrl: Number(row.net_brl),
    payAmount: Number(row.pay_amount),
    payCurrency: row.pay_currency,
    payNetwork: row.pay_network,
    toAddress: row.to_address,
    status: row.status,
    txHash: row.tx_hash,
    failReason: row.fail_reason,
    createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
    completedAt: row.completed_at,
  }
}

// 验证TRON地址格式
export function isValidTronAddress(address) {
  return typeof address === 'string' && /^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(address.trim())
}

/** @deprecated 请使用 wallet.createWithdrawWithDeduct */
export async function createWithdrawOrder(userId, brlAmount, usdtAddress, fee, netBrl) {
  const { createWithdrawWithDeduct } = await import('./wallet.mjs')
  const result = await createWithdrawWithDeduct({
    userId,
    amount: brlAmount,
    fee,
    netBrl,
    usdtAddress,
    uniqueId: `withdraw:legacy:${Date.now()}`,
  })
  return result.order
}

// 获取提现订单
export async function getWithdrawOrder(orderId, userId) {
  const row = await queryOne('SELECT * FROM withdraw_orders WHERE id = ?', [Number(orderId)])
  const order = rowToOrder(row)
  if (!order) return null
  if (userId && order.userId !== userId) return null
  return order
}

// 完成提现订单
export async function completeWithdrawOrder(order, txHash) {
  const row = await queryOne(
    "SELECT * FROM withdraw_orders WHERE id = ? AND status = 'pending'",
    [order.id],
  )
  if (!row) return { ok: false, reason: 'invalid' }

  const hash = txHash || `manual-${Date.now()}`
  await execute(
    `UPDATE withdraw_orders SET status = 'completed', tx_hash = ?, completed_at = NOW() WHERE id = ?`,
    [hash, order.id],
  )
  await updateTransactionByOrder(order.id, 'withdraw', { status: 'completed', txHash: hash })

  const updated = await getWithdrawOrder(order.id)
  return { ok: true, order: updated }
}

// 列出提现订单
export async function listWithdrawOrders({ status, userId, username, limit = 100, offset = 0 } = {}) {
  let sql = `
    SELECT w.*, u.username
    FROM withdraw_orders w
    LEFT JOIN users u ON u.id = w.user_id
    WHERE 1=1
  `
  const params = []
  if (status) {
    sql += ' AND w.status = ?'
    params.push(status)
  }
  if (userId) {
    sql += ' AND w.user_id = ?'
    params.push(Number(userId))
  }
  if (username) {
    sql += ' AND u.username LIKE ?'
    params.push(`%${username}%`)
  }
  const lim = Math.max(1, Math.min(Number(limit) || 100, 500))
  const off = Math.max(0, Number(offset) || 0)
  sql += ` ORDER BY w.created_at DESC LIMIT ${lim} OFFSET ${off}`
  const rows = await query(sql, params)
  return rows.map((row) => ({
    ...rowToOrder(row),
    username: row.username || '',
  }))
}

// 统计提现订单数量
export async function countWithdrawOrders({ status, userId, username } = {}) {
  let sql = `
    SELECT COUNT(*) AS cnt
    FROM withdraw_orders w
    LEFT JOIN users u ON u.id = w.user_id
    WHERE 1=1
  `
  const params = []
  if (status) {
    sql += ' AND w.status = ?'
    params.push(status)
  }
  if (userId) {
    sql += ' AND w.user_id = ?'
    params.push(Number(userId))
  }
  if (username) {
    sql += ' AND u.username LIKE ?'
    params.push(`%${username}%`)
  }
  const row = await queryOne(sql, params)
  return Number(row?.cnt || 0)
}

// 拒绝提现订单（原子退款）
export async function rejectWithdrawOrder(order, reason = 'rejected') {
  try {
    await refundWithdraw(
      order.userId,
      order.amountBrl,
      order.id,
      `refund:withdraw:${order.id}`,
      reason,
    )
    await updateTransactionByOrder(order.id, 'withdraw', { status: 'failed' })
    return { ok: true }
  } catch (err) {
    if (err instanceof WalletError && err.code === 'invalid_order') {
      return { ok: false, reason: 'invalid' }
    }
    throw err
  }
}
