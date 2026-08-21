import { query, queryOne, execute, withTransaction, queryConn, queryOneConn } from '../db.mjs'

export class WalletError extends Error {
  constructor(code, message) {
    super(message)
    this.code = code
  }
}

/** 金额 → 分（整数运算，禁止浮点加减） */
export function toCents(amount) {
  const n = Number(amount)
  if (!Number.isFinite(n)) throw new WalletError('invalid_amount', '金额无效')
  return BigInt(Math.round(n * 100))
}

/** 分 → 金额（保留两位小数） */
export function fromCents(cents) {
  return Number(cents) / 100
}

/** 校验并规范化金额为正数（两位小数） */
export function normalizeAmount(amount) {
  const n = Number(amount)
  if (!Number.isFinite(n) || n <= 0) return null
  return Math.round(n * 100) / 100
}

export async function ensureWalletSchema() {
  await execute(`
    CREATE TABLE IF NOT EXISTS wallet_log (
      id BIGINT PRIMARY KEY AUTO_INCREMENT,
      user_id BIGINT NOT NULL,
      order_no VARCHAR(64) NOT NULL DEFAULT '',
      unique_id VARCHAR(64) NOT NULL,
      wallet VARCHAR(16) NOT NULL COMMENT 'main|game',
      type VARCHAR(32) NOT NULL,
      amount_cents BIGINT NOT NULL COMMENT '正加负扣，单位分',
      before_cents BIGINT NOT NULL,
      after_cents BIGINT NOT NULL,
      remark VARCHAR(200) DEFAULT '',
      create_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE KEY idx_unique_id (unique_id),
      KEY idx_user (user_id),
      KEY idx_order (order_no)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `)
  await execute(`
    UPDATE users
    SET game_balance = game_balance + balance, balance = 0
    WHERE balance > 0
  `)
}

async function lockUserWallet(conn, userId) {
  const row = await queryOneConn(
    conn,
    'SELECT id, balance, game_balance, game_in_play, gift_balance FROM users WHERE id = ? FOR UPDATE',
    [userId],
  )
  if (!row) throw new WalletError('user_not_found', '用户不存在')
  return {
    userId: Number(row.id),
    balanceCents: toCents(row.balance),
    gameBalanceCents: toCents(row.game_balance),
    gameInPlayCents: toCents(row.game_in_play || 0),
    giftBalanceCents: toCents(row.gift_balance || 0),
  }
}

function walletSnapshot(w, extra = {}) {
  const gameBalance = fromCents(w.gameBalanceCents)
  return {
    balance: gameBalance,
    gameBalance,
    gameInPlay: fromCents(w.gameInPlayCents),
    ...extra,
  }
}

function withdrawableCents(wallet) {
  const left = wallet.gameBalanceCents - wallet.giftBalanceCents
  return left > 0n ? left : 0n
}

/** 可提现余额 = 游戏钱包 − 赠送锁定 */
export function calcWithdrawableBalance(user) {
  const balance = Number(user?.gameBalance) || 0
  const gift = Number(user?.giftBalance) || 0
  return Math.max(0, Math.round((balance - gift) * 100) / 100)
}

async function capGiftBalance(conn, userId) {
  await conn.execute(
    'UPDATE users SET gift_balance = LEAST(gift_balance, game_balance) WHERE id = ? AND gift_balance >= 0',
    [userId],
  )
}

async function addGiftBalance(conn, userId, giftAmount) {
  const val = normalizeAmount(giftAmount)
  if (!val) return
  await conn.execute(
    'UPDATE users SET gift_balance = gift_balance + ? WHERE id = ?',
    [val, userId],
  )
  await capGiftBalance(conn, userId)
}

function giftUsedByTransfer(wallet, amountCents) {
  const free = withdrawableCents(wallet)
  return amountCents > free ? amountCents - free : 0n
}

/** 仅更新游戏钱包字段，绝不碰主钱包（避免进退游用旧快照盖掉充值/加款） */
async function persistGameColumns(conn, userId, gameBalance, gameInPlay) {
  const game = fromCents(toCents(gameBalance))
  const inPlay = fromCents(toCents(gameInPlay))
  if (toCents(gameBalance) < 0n || toCents(gameInPlay) < 0n) {
    throw new WalletError('negative_balance', '余额不能为负数')
  }
  const [result] = await conn.execute(
    'UPDATE users SET game_balance = ?, game_in_play = ? WHERE id = ? AND game_balance >= 0',
    [game, inPlay, userId],
  )
  if (!result.affectedRows) throw new WalletError('update_failed', '余额更新失败')
  return { gameBalance: game, gameInPlay: inPlay }
}

function moneyToCentsNonNeg(amount) {
  const n = Number(amount)
  if (!Number.isFinite(n) || n < 0) throw new WalletError('invalid_amount', '金额无效')
  return toCents(Math.round(n * 100) / 100)
}

/** 幂等检查与落库使用同一 unique_id（带 :game 后缀） */
function gameLogKey(idem) {
  const key = `${idem}:game`
  if (key.length > 64) throw new WalletError('invalid_idempotency', '幂等号过长')
  return key
}

async function hasUniqueId(conn, uniqueId) {
  const row = await queryOneConn(conn, 'SELECT id FROM wallet_log WHERE unique_id = ? LIMIT 1', [uniqueId])
  return !!row
}

async function insertWalletLog(conn, {
  userId,
  orderNo = '',
  uniqueId,
  wallet,
  type,
  amountCents,
  beforeCents,
  afterCents,
  remark = '',
}) {
  await conn.execute(
    `INSERT INTO wallet_log
      (user_id, order_no, unique_id, wallet, type, amount_cents, before_cents, after_cents, remark)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      userId,
      String(orderNo || ''),
      uniqueId,
      wallet,
      type,
      Number(amountCents),
      Number(beforeCents),
      Number(afterCents),
      remark.slice(0, 200),
    ],
  )
}

async function persistBalances(conn, userId, _balanceCents, gameBalanceCents, giftBalanceCents = undefined) {
  const balanceCents = 0n
  const balance = 0
  const gameBalance = fromCents(gameBalanceCents)
  if (gameBalanceCents < 0n) {
    throw new WalletError('negative_balance', '余额不能为负数')
  }
  if (giftBalanceCents !== undefined) {
    if (giftBalanceCents < 0n) throw new WalletError('negative_balance', '赠送余额不能为负数')
    const giftBalance = fromCents(giftBalanceCents)
    const [result] = await conn.execute(
      'UPDATE users SET balance = 0, game_balance = ?, gift_balance = ? WHERE id = ? AND game_balance >= 0 AND gift_balance >= 0',
      [gameBalance, giftBalance, userId],
    )
    if (!result.affectedRows) throw new WalletError('update_failed', '余额更新失败')
    return { balance: gameBalance, gameBalance, giftBalance }
  }
  const [result] = await conn.execute(
    'UPDATE users SET balance = 0, game_balance = ? WHERE id = ? AND game_balance >= 0',
    [gameBalance, userId],
  )
  if (!result.affectedRows) throw new WalletError('update_failed', '余额更新失败')
  return { balance: gameBalance, gameBalance }
}

async function idempotentSnapshot(conn, userId, uniqueId) {
  if (!(await hasUniqueId(conn, uniqueId))) return null
  const w = await lockUserWallet(conn, userId)
  return walletSnapshot(w, { duplicate: true })
}

function requireUniqueId(uniqueId) {
  const id = String(uniqueId || '').trim()
  if (!id || id.length > 64) throw new WalletError('invalid_idempotency', '缺少有效幂等号 uniqueId')
  return id
}

function money2(n) {
  return Math.round(Number(n) * 100) / 100
}

/** 游戏钱包只保留整数 USDT，小数部分（分） */
function splitGameIntegerCents(gameBalanceCents) {
  if (gameBalanceCents <= 0n) return { intCents: 0n, fracCents: 0n }
  const wholeUnits = gameBalanceCents / 100n
  const intCents = wholeUnits * 100n
  return { intCents, fracCents: gameBalanceCents - intCents }
}

/** 单钱包模式：游戏钱包小数不再转主钱包 */
async function applySweepGameFractionInTx(conn, userId, w, _uniqueId) {
  return {
    balance: fromCents(w.gameBalanceCents),
    gameBalance: fromCents(w.gameBalanceCents),
    swept: 0,
  }
}

/** 单钱包模式：不再扫小数到主钱包 */
export async function sweepGameFractionToMain(userId, uniqueId) {
  requireUniqueId(uniqueId)
  return withTransaction(async (conn) => {
    const w = await lockUserWallet(conn, userId)
    return applySweepGameFractionInTx(conn, userId, w, uniqueId)
  })
}

/** 已统一为游戏钱包，主↔游戏划转已停用 */
export async function transferToGame(userId, _amount, uniqueId) {
  requireUniqueId(uniqueId)
  return withTransaction(async (conn) => {
    const w = await lockUserWallet(conn, userId)
    return {
      ...walletSnapshot(w),
      transferred: 0,
      notice: '已统一为游戏钱包，充值与奖励直接进入游戏钱包，无需划转',
    }
  })
}

/** 已统一为游戏钱包，主↔游戏划转已停用 */
export async function transferToMain(userId, _amount, uniqueId) {
  requireUniqueId(uniqueId)
  return withTransaction(async (conn) => {
    const w = await lockUserWallet(conn, userId)
    return walletSnapshot(w)
  })
}

/** 回收后同步余额（仅游戏钱包） */
export async function applyRecoveredBalances(userId, _balance, gameBalance, uniqueId) {
  const idem = requireUniqueId(uniqueId)
  const targetGame = toCents(gameBalance)
  if (targetGame < 0n) throw new WalletError('invalid_amount', '余额无效')

  return withTransaction(async (conn) => {
    const dup = await idempotentSnapshot(conn, userId, idem)
    if (dup) return dup

    const w = await lockUserWallet(conn, userId)
    const saved = await persistBalances(conn, userId, 0n, targetGame)

    const gameDelta = targetGame - w.gameBalanceCents
    if (gameDelta !== 0n) {
      await insertWalletLog(conn, {
        userId,
        uniqueId: `${idem}:game`,
        wallet: 'game',
        type: 'recover_all',
        amountCents: gameDelta,
        beforeCents: w.gameBalanceCents,
        afterCents: targetGame,
        remark: '回收同步游戏钱包',
      })
    }

    return saved
  })
}

/** 本地模式：单钱包无需转回主钱包 */
export async function recoverAllLocal(userId, uniqueId) {
  const idem = requireUniqueId(uniqueId)

  return withTransaction(async (conn) => {
    const dup = await idempotentSnapshot(conn, userId, idem)
    if (dup) return dup

    const w = await lockUserWallet(conn, userId)
    return walletSnapshot(w)
  })
}

/**
 * 进入游戏落库：按 deposited 从当前游戏钱包扣减（主钱包不动）。
 * 幂等键与 wallet_log.unique_id 一致为 `${uniqueId}:game`。
 */
export async function applyGameSessionStart(userId, {
  gameInPlay = 0,
  deposited = 0,
  refunded = 0,
  uniqueId,
}) {
  const idem = requireUniqueId(uniqueId)
  const logKey = gameLogKey(idem)
  const depositCents = moneyToCentsNonNeg(deposited)
  const inPlayCents = moneyToCentsNonNeg(gameInPlay)
  const dep = money2(deposited)
  const ref = money2(refunded)

  return withTransaction(async (conn) => {
    const dup = await idempotentSnapshot(conn, userId, logKey)
    if (dup) {
      return dup
    }

    const w = await lockUserWallet(conn, userId)
    let newGame = w.gameBalanceCents
    if (depositCents > 0n) {
      if (w.gameBalanceCents < depositCents) {
        throw new WalletError('insufficient', '游戏钱包余额不足以上分')
      }
      newGame = w.gameBalanceCents - depositCents
    }
    const saved = await persistGameColumns(conn, userId, fromCents(newGame), fromCents(inPlayCents))

    await insertWalletLog(conn, {
      userId,
      uniqueId: logKey,
      wallet: 'game',
      type: 'game_enter',
      amountCents: newGame - w.gameBalanceCents,
      beforeCents: w.gameBalanceCents,
      afterCents: newGame,
      remark: `进入游戏（上分${dep}${ref > 0 ? `，本地留${ref}` : ''}）`.slice(0, 200),
    })

    return {
      ...walletSnapshot(w, {
        gameBalance: saved.gameBalance,
        gameInPlay: saved.gameInPlay,
      }),
      duplicate: false,
    }
  })
}

/**
 * 本局进游之后，已经通过 game_recover 入账的金额（分）。
 * 结算时必须扣掉，否则「先提回入账 + 再本局结算」会双加。
 */
async function recoveredCentsSinceLastEnter(conn, userId) {
  const lastEnter = await queryOneConn(
    conn,
    `SELECT id FROM wallet_log
     WHERE user_id = ? AND type = 'game_enter'
     ORDER BY id DESC LIMIT 1`,
    [userId],
  )
  if (!lastEnter?.id) return 0n
  const row = await queryOneConn(
    conn,
    `SELECT COALESCE(SUM(amount_cents), 0) AS total
     FROM wallet_log
     WHERE user_id = ? AND type = 'game_recover' AND id > ? AND amount_cents > 0
       AND unique_id NOT LIKE '%:rf:%'
       AND unique_id NOT LIKE '%:rb:%'`,
    [userId, lastEnter.id],
  )
  const raw = row?.total
  if (raw == null) return 0n
  return typeof raw === 'bigint' ? raw : BigInt(raw)
}

/**
 * 退出结算：只把 recovered 增量加回游戏钱包，并更新 game_in_play。
 * 不写主钱包，避免用进游前快照覆盖并发充值/加款。
 * 若本局期间已有上游提回入账，只补差额，禁止双加。
 * 有进游基数时写入 bets，供合营总输赢/净盈利统计。
 */
export async function settleGameExit(userId, {
  gameInPlay = 0,
  recovered = 0,
  pnl = 0,
  sessionBaseline = 0,
  uniqueId,
  gameName = '',
}) {
  const idem = requireUniqueId(uniqueId)
  const logKey = gameLogKey(idem)
  const recoveredCents = moneyToCentsNonNeg(recovered)
  const inPlayCents = moneyToCentsNonNeg(gameInPlay)
  const pnlVal = money2(pnl)
  const baseline = money2(sessionBaseline)
  const recoveredVal = money2(recovered)

  return withTransaction(async (conn) => {
    const dup = await idempotentSnapshot(conn, userId, logKey)
    if (dup) {
      const w = await lockUserWallet(conn, userId)
      return {
        ...dup,
        pnl: pnlVal,
        recovered: recoveredVal,
        sessionBaseline: baseline,
        gameInPlay: fromCents(w.gameInPlayCents),
      }
    }

    const w = await lockUserWallet(conn, userId)
    const already = await recoveredCentsSinceLastEnter(conn, userId)
    const creditCents = recoveredCents > already ? recoveredCents - already : 0n
    const newGame = w.gameBalanceCents + creditCents
    const saved = await persistGameColumns(conn, userId, fromCents(newGame), fromCents(inPlayCents))

    const pnlSign = pnlVal >= 0 ? '+' : ''
    let remark = baseline > 0
      ? `本局结算 ${pnlSign}${pnlVal}（进游${baseline} 回${recoveredVal}）`
      : `本局结算 回${recoveredVal}`
    if (already > 0n) {
      remark += `；已提回抵扣${fromCents(already)}`
    }

    await insertWalletLog(conn, {
      userId,
      uniqueId: logKey,
      wallet: 'game',
      type: 'game_settle',
      amountCents: creditCents,
      beforeCents: w.gameBalanceCents,
      afterCents: newGame,
      remark: remark.slice(0, 200),
    })

    // 合营：本局写入 bets（player net_amount；平台总输赢 = -SUM(net)）
    if (baseline >= 0.01) {
      await recordSessionBetWithConn(conn, {
        userId,
        betAmount: baseline,
        netAmount: pnlVal,
        gameName: gameName || '游戏对局',
        settleKey: logKey,
      })
    }

    return {
      ...walletSnapshot(w, {
        gameBalance: saved.gameBalance,
        gameInPlay: saved.gameInPlay,
        pnl: pnlVal,
        recovered: recoveredVal,
        credited: fromCents(creditCents),
        sessionBaseline: baseline,
        swept: 0,
      }),
    }
  })
}

function sqlDatetimeNow() {
  return new Date().toISOString().slice(0, 19).replace('T', ' ')
}

/** 稳定 bet id（同一次结算幂等，不依赖时间） */
function betIdFromSettleKey(settleKey) {
  let h = 2166136261
  const s = String(settleKey || 'settle')
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  const a = Math.abs(h >>> 0)
  const b = Math.abs(Math.imul(h, 2654435761) >>> 0)
  return Number(`1${String(a).padStart(9, '0')}${String(b % 100000).padStart(5, '0')}`.slice(0, 15))
}

async function recordSessionBetWithConn(conn, {
  userId,
  betAmount,
  netAmount,
  gameName = '游戏对局',
  settleKey = '',
}) {
  const bet = money2(betAmount)
  if (bet < 0.01) return
  const net = money2(netAmount)
  const betId = betIdFromSettleKey(settleKey || `${userId}:${bet}:${net}:${Date.now()}`)
  const createdAt = sqlDatetimeNow()
  try {
    await conn.execute(
      `INSERT INTO bets (id, user_id, game_name, bet_amount, net_amount, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [betId, userId, String(gameName || '游戏对局').slice(0, 128), bet, net, createdAt],
    )
  } catch (err) {
    // 主键冲突：同 settleKey 重试，视为已记
    if (!/ER_DUP_ENTRY|Duplicate/i.test(String(err?.message || err))) throw err
    return
  }
  await conn.execute(
    'UPDATE users SET total_bet = total_bet + ? WHERE id = ?',
    [bet, userId],
  )
  await conn.execute(
    'UPDATE referrals SET total_bet = total_bet + ? WHERE user_id = ?',
    [bet, userId],
  ).catch(() => {})
}

/** 仅更新 game_in_play（进游部分上分后校正） */
export async function setGameInPlay(userId, gameInPlay) {
  const inPlayCents = moneyToCentsNonNeg(gameInPlay)
  return withTransaction(async (conn) => {
    const w = await lockUserWallet(conn, userId)
    const saved = await persistGameColumns(conn, userId, fromCents(w.gameBalanceCents), fromCents(inPlayCents))
    return walletSnapshot(w, {
      gameBalance: saved.gameBalance,
      gameInPlay: saved.gameInPlay,
    })
  })
}

/** 后台/扫游：把上游回收额增量记入游戏钱包（带账本） */
export async function creditGameRecovery(userId, recovered, {
  clearInPlay = false,
  /** 对局中（game_in_play>0）默认拒绝入账，避免与本局结算双加；进游失败退回可开 */
  allowDuringInPlay = false,
  uniqueId,
  remark = '上游回收至游戏钱包',
} = {}) {
  const idem = requireUniqueId(uniqueId)
  const logKey = gameLogKey(idem)
  const recoveredCents = moneyToCentsNonNeg(recovered || 0)

  return withTransaction(async (conn) => {
    const dup = await idempotentSnapshot(conn, userId, logKey)
    if (dup) {
      const w = await lockUserWallet(conn, userId)
      return {
        ...dup,
        gameInPlay: fromCents(w.gameInPlayCents),
        duplicate: true,
      }
    }

    const w = await lockUserWallet(conn, userId)
    // 对局锁定中：只允许 settleGameExit 入账（进游失败退回除外）
    if (!allowDuringInPlay && !clearInPlay && w.gameInPlayCents >= 1n) {
      console.warn(
        '[wallet] skip recover credit during in-play',
        userId,
        fromCents(w.gameInPlayCents),
        fromCents(recoveredCents),
      )
      return {
        ...walletSnapshot(w),
        skippedInPlay: true,
        duplicate: false,
      }
    }

    const newGame = w.gameBalanceCents + recoveredCents
    const newInPlay = clearInPlay ? 0n : w.gameInPlayCents
    const saved = await persistGameColumns(conn, userId, fromCents(newGame), fromCents(newInPlay))

    await insertWalletLog(conn, {
      userId,
      uniqueId: logKey,
      wallet: 'game',
      type: 'game_recover',
      amountCents: recoveredCents,
      beforeCents: w.gameBalanceCents,
      afterCents: newGame,
      remark: String(remark).slice(0, 200),
    })

    return walletSnapshot(w, {
      gameBalance: saved.gameBalance,
      gameInPlay: saved.gameInPlay,
      swept: 0,
    })
  })
}

/** 提现扣款 + 创建订单（同一事务） */
export async function createWithdrawWithDeduct({
  userId,
  amount,
  fee,
  netBrl,
  usdtAddress,
  uniqueId,
}) {
  const { calcPayAmountUsdt } = await import('./payment.mjs')
  const { config } = await import('../config.mjs')
  const val = normalizeAmount(amount)
  if (!val) throw new WalletError('invalid_amount', '金额无效')
  const idem = requireUniqueId(uniqueId)
  const amountCents = toCents(val)
  const orderId = Date.now()
  const payAmount = calcPayAmountUsdt(netBrl, orderId)
  const createdAt = new Date()

  return withTransaction(async (conn) => {
    const dup = await idempotentSnapshot(conn, userId, idem)
    if (dup) {
      const logRow = await queryOneConn(conn, 'SELECT order_no FROM wallet_log WHERE unique_id = ? LIMIT 1', [idem])
      if (logRow?.order_no) {
        const orderRow = await queryOneConn(conn, 'SELECT * FROM withdraw_orders WHERE id = ?', [Number(logRow.order_no)])
        if (orderRow) {
          return { ...dup, order: mapWithdrawRow(orderRow) }
        }
      }
      return dup
    }

    const w = await lockUserWallet(conn, userId)
    const withdrawable = withdrawableCents(w)
    if (amountCents > withdrawable) {
      const locked = fromCents(w.giftBalanceCents)
      throw new WalletError(
        'gift_locked',
        locked > 0
          ? `赠送金额 ${locked} USDT 不可提现，最多可提 ${fromCents(withdrawable)} USDT`
          : '可提现余额不足',
      )
    }
    if (w.gameBalanceCents < amountCents) throw new WalletError('insufficient', '余额不足')

    const newGame = w.gameBalanceCents - amountCents
    const saved = await persistBalances(conn, userId, 0n, newGame, w.giftBalanceCents)

    await insertWalletLog(conn, {
      userId,
      orderNo: String(orderId),
      uniqueId: idem,
      wallet: 'game',
      type: 'withdraw',
      amountCents: -amountCents,
      beforeCents: w.gameBalanceCents,
      afterCents: newGame,
      remark: `提现申请 ${val}`,
    })

    await conn.execute(
      `INSERT INTO withdraw_orders (
        id, user_id, amount_brl, fee_brl, net_brl, pay_amount, pay_currency,
        pay_network, to_address, status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)`,
      [
        orderId,
        userId,
        val,
        fee,
        netBrl,
        payAmount,
        config.payment.currency,
        config.payment.network,
        usdtAddress.trim(),
        createdAt,
      ],
    )

    return {
      ...saved,
      order: {
        id: orderId,
        userId,
        amountBrl: val,
        feeBrl: fee,
        netBrl,
        payAmount,
        payCurrency: config.payment.currency,
        payNetwork: config.payment.network,
        toAddress: usdtAddress.trim(),
        status: 'pending',
        txHash: null,
        createdAt: createdAt.toISOString(),
      },
    }
  })
}

/** 提现拒绝退款 */
export async function refundWithdraw(userId, amount, orderId, uniqueId, reason = 'rejected') {
  const val = normalizeAmount(amount)
  if (!val) throw new WalletError('invalid_amount', '金额无效')
  const idem = requireUniqueId(uniqueId || `refund:withdraw:${orderId}`)
  const amountCents = toCents(val)

  return withTransaction(async (conn) => {
    const dup = await idempotentSnapshot(conn, userId, idem)
    if (dup) return dup

    const orderRow = await queryOneConn(
      conn,
      "SELECT * FROM withdraw_orders WHERE id = ? AND status = 'pending' FOR UPDATE",
      [Number(orderId)],
    )
    if (!orderRow) throw new WalletError('invalid_order', '提现订单无效或已处理')

    const w = await lockUserWallet(conn, userId)
    const newGame = w.gameBalanceCents + amountCents
    const saved = await persistBalances(conn, userId, 0n, newGame)

    await insertWalletLog(conn, {
      userId,
      orderNo: String(orderId),
      uniqueId: idem,
      wallet: 'game',
      type: 'withdraw_refund',
      amountCents,
      beforeCents: w.gameBalanceCents,
      afterCents: newGame,
      remark: `提现拒绝退款 ${val}`,
    })

    await conn.execute(
      `UPDATE withdraw_orders SET status = 'failed', fail_reason = ?, completed_at = NOW() WHERE id = ?`,
      [String(reason || 'rejected').slice(0, 255), Number(orderId)],
    )

    return saved
  })
}

async function creditMainWithConn(conn, userId, amount, {
  uniqueId,
  orderNo = '',
  remark = '充值入账',
  type = 'deposit',
  giftAmount = 0,
} = {}) {
  const val = normalizeAmount(amount)
  if (!val) throw new WalletError('invalid_amount', '金额无效')
  const idem = requireUniqueId(uniqueId)
  const amountCents = toCents(val)

  const dup = await idempotentSnapshot(conn, userId, idem)
  if (dup) return dup

  const w = await lockUserWallet(conn, userId)
  const newGame = w.gameBalanceCents + amountCents
  const saved = await persistBalances(conn, userId, 0n, newGame, w.giftBalanceCents)

  await insertWalletLog(conn, {
    userId,
    orderNo: String(orderNo),
    uniqueId: idem,
    wallet: 'game',
    type,
    amountCents,
    beforeCents: w.gameBalanceCents,
    afterCents: newGame,
    remark,
  })

  const giftVal = normalizeAmount(giftAmount)
  if (giftVal) {
    await addGiftBalance(conn, userId, giftVal)
    await insertWalletLog(conn, {
      userId,
      orderNo: String(orderNo),
      uniqueId: `${idem}:gift`,
      wallet: 'game',
      type: 'deposit_gift',
      amountCents: 0n,
      beforeCents: newGame,
      afterCents: newGame,
      remark: `充值赠送锁定 ${giftVal} USDT(不可提现)`,
    })
    const row = await queryOneConn(conn, 'SELECT gift_balance FROM users WHERE id = ?', [userId])
    saved.giftBalance = Number(row?.gift_balance) || 0
  }

  return saved
}

/** 充值入账（游戏钱包） */
export async function creditMain(userId, amount, {
  uniqueId,
  orderNo = '',
  remark = '充值入账',
  type = 'deposit',
  giftAmount = 0,
} = {}) {
  return withTransaction(async (conn) => creditMainWithConn(conn, userId, amount, {
    uniqueId,
    orderNo,
    remark,
    type,
    giftAmount,
  }))
}

export { creditMainWithConn }

/** 管理员调账（默认游戏钱包） */
export async function adjustWallet(userId, { wallet = 'game', delta, uniqueId, remark = '' } = {}) {
  const n = Number(delta)
  if (!Number.isFinite(n) || n === 0) throw new WalletError('invalid_amount', '请输入有效金额')
  const idem = requireUniqueId(uniqueId)
  const deltaCents = toCents(Math.abs(n))
  const signedDelta = n > 0 ? deltaCents : -deltaCents

  return withTransaction(async (conn) => {
    const dup = await idempotentSnapshot(conn, userId, idem)
    if (dup) return dup

    const w = await lockUserWallet(conn, userId)
    let newGame = w.gameBalanceCents + signedDelta
    if (newGame < 0n) {
      const live = fromCents(w.gameBalanceCents)
      const inPlay = fromCents(w.gameInPlayCents)
      throw new WalletError(
        'insufficient',
        inPlay >= 0.01
          ? `余额不足：本地仅 ${live} USDT（另有 ${inPlay} USDT 在对局中，请先退出/提回后再扣）`
          : `余额不足：当前游戏钱包仅 ${live} USDT（若弹窗显示更多，多半是进游后未刷新）`,
      )
    }

    // 游戏余额下调时，赠送锁定不得超过游戏余额
    let newGift = w.giftBalanceCents
    if (newGift > newGame) newGift = newGame

    const saved = await persistBalances(conn, userId, 0n, newGame, newGift)

    await insertWalletLog(conn, {
      userId,
      uniqueId: idem,
      wallet: wallet === 'main' ? 'main' : 'game',
      type: 'admin_adjust',
      amountCents: signedDelta,
      beforeCents: w.gameBalanceCents,
      afterCents: newGame,
      remark: remark || (n > 0 ? '管理员加款' : '管理员扣款'),
    })

    return { ...saved, giftBalance: fromCents(newGift) }
  })
}

function mapWithdrawRow(row) {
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
    createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
  }
}

/** 对账：流水累计 vs 用户余额（分） */
export async function reconcileBalances({ userId } = {}) {
  let users
  if (userId) {
    users = await query('SELECT id, balance, game_balance FROM users WHERE id = ?', [userId])
  } else {
    users = await query('SELECT id, balance, game_balance FROM users')
  }

  const mismatches = []
  for (const user of users) {
    const uid = Number(user.id)
    const mainLogs = await queryOne(
      `SELECT COALESCE(SUM(amount_cents), 0) AS total
       FROM wallet_log WHERE user_id = ? AND wallet = 'main'`,
      [uid],
    )
    const gameLogs = await queryOne(
      `SELECT COALESCE(SUM(amount_cents), 0) AS total
       FROM wallet_log WHERE user_id = ? AND wallet = 'game'`,
      [uid],
    )

    const logMain = BigInt(mainLogs?.total || 0)
    const logGame = BigInt(gameLogs?.total || 0)
    const dbMain = toCents(user.balance)
    const dbGame = toCents(user.game_balance)

    if (logMain !== dbMain || logGame !== dbGame) {
      mismatches.push({
        userId: uid,
        dbMain: fromCents(dbMain),
        logMain: fromCents(logMain),
        dbGame: fromCents(dbGame),
        logGame: fromCents(logGame),
      })
    }
  }
  return mismatches
}
