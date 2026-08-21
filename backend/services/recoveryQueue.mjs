/**
 * 上游余额后台回收队列：退出/查询失败时入队，不阻塞玩家进游戏。
 * 进游戏、定时器会再次尝试，直到该用户各线路上游余额为 0。
 *
 * 写库存规则：只加「本次 recovered」，禁止用过期绝对值覆盖当前 game_balance。
 */
import { AsyncLocalStorage } from 'node:async_hooks'
import { config } from '../config.mjs'
import { normalizeApiCode, recoverAllProviders, recoverProviderToGameWallet } from './game.mjs'
import { creditGameRecovery } from './wallet.mjs'
import { gameCurrencyToUsdt, resolveUserGameCurrency } from './gameCurrency.mjs'

const pending = new Map() // userId -> { codes: Set<string>, attempts: number, nextAt: number }
const locks = new Map() // userId -> Promise chain（同用户串行）
const lockStore = new AsyncLocalStorage() // 可重入：同一调用链内不再排队
const MAX_ATTEMPTS = 40
const BASE_DELAY_MS = 8000
/** 对局开始后这段时间内禁止后台自动结算/提回，避免把正在玩的钱提前抽走 */
const LIVE_SESSION_GRACE_MS = 3 * 60 * 1000
let timer = null
let deps = null
let ticking = false

function money2(n) {
  return Math.round(Number(n) * 100) / 100
}

// 检查是否在对局中
async function isLiveInPlaySession(userId) {
  try {
    const { queryOne } = await import('../db.mjs')
    const row = await queryOne(
      `SELECT create_time FROM wallet_log
        WHERE user_id = ? AND type = 'game_enter'
        ORDER BY id DESC LIMIT 1`,
      [userId],
    )
    if (!row?.create_time) return false
    const started = new Date(row.create_time).getTime()
    if (!Number.isFinite(started)) return false
    return Date.now() - started < LIVE_SESSION_GRACE_MS
  } catch {
    return true
  }
}

// 调度上游回收
export function scheduleUpstreamRecovery(userId, apiCode = '*') {
  if (!userId || !config.gameApi?.enabled) return
  const id = String(userId)
  const code = apiCode === '*' ? '*' : normalizeApiCode(apiCode)
  let row = pending.get(id)
  if (!row) {
    row = { codes: new Set(), attempts: 0, nextAt: Date.now() }
    pending.set(id, row)
  }
  row.codes.add(code)
  row.nextAt = Math.min(row.nextAt || Date.now(), Date.now() + 200)
  ensureTimer()
  void tick().catch((err) => console.warn('[recover-queue]', err?.message || err))
}

/** 退出已收净时清掉待回收队列，避免后台再点点加余额导致页面一直跳 */
export function clearUpstreamRecovery(userId) {
  if (!userId) return
  pending.delete(String(userId))
}

// 确保定时器
function ensureTimer() {
  if (timer || !deps) return
  timer = setInterval(() => {
    tick().catch((err) => console.warn('[recover-queue]', err?.message || err))
  }, 2000)
  if (typeof timer.unref === 'function') timer.unref()
}

// 启动上游回收工作器
export function startUpstreamRecoveryWorker(handlers) {
  deps = handlers
  ensureTimer()
}

/** 同用户串行：进游/退游/后台回收共用；同一 async 链可重入，避免嵌套死锁 */
export function withUserMoneyLock(userId, fn) {
  const id = String(userId)
  const held = lockStore.getStore()
  if (held && held.has(id)) {
    return Promise.resolve().then(fn)
  }

  const prev = locks.get(id) || Promise.resolve()
  const run = () => {
    const nextHeld = new Set(held || [])
    nextHeld.add(id)
    return lockStore.run(nextHeld, fn)
  }
  const next = prev.then(run, run).finally(() => {
    if (locks.get(id) === next) locks.delete(id)
  })
  locks.set(id, next)
  return next
}

// 定时器执行
async function tick() {
  if (!deps || ticking) return
  ticking = true
  const now = Date.now()
  try {
    await reconcileOrphanWithdrawCredits()
    await reconcileOrphanDeposits()
    for (const [userId, row] of [...pending.entries()]) {
      if (row.nextAt > now) continue
      if (row.attempts >= MAX_ATTEMPTS) {
        console.warn('[recover-queue] give up user', userId)
        pending.delete(userId)
        continue
      }
      row.attempts += 1
      row.nextAt = now + BASE_DELAY_MS * Math.min(6, row.attempts)

      try {
        await withUserMoneyLock(userId, () => runRecovery(userId, row))
      } catch (err) {
        console.warn('[recover-queue] user', userId, err?.message || err)
      }
    }
  } finally {
    ticking = false
  }
}

/** 仅清理 game_in_play；未入账的提回统一交给 outbox reconcile（同一 transferNo） */
async function applyRecoveredDelta(userId, recovered, clearInPlay) {
  if (!clearInPlay) {
    const { findUser } = deps
    return findUser(userId)
  }
  const { setGameInPlay } = await import('./wallet.mjs')
  return setGameInPlay(userId, 0)
}

/** 补齐：上游提回成功但本地入账失败的 outbox */
async function reconcileOrphanWithdrawCredits() {
  try {
    const { listUncreditedWithdraws, markTransferCredited } = await import('./transferOutbox.mjs')
    const rows = await listUncreditedWithdraws(30)
    for (const row of rows) {
      const displayAmount = money2((Number(row.amountCents) || 0) / 100)
      if (displayAmount < 0.01 || !row.userId) continue
      let gameCurrency = await resolveUserGameCurrency(null)
      if (deps?.findUser) {
        const user = await deps.findUser(row.userId)
        if (user) gameCurrency = await resolveUserGameCurrency(user)
      }
      const amount = await gameCurrencyToUsdt(displayAmount, gameCurrency)
      if (amount < 0.01) continue
      try {
        await withUserMoneyLock(row.userId, async () => {
          // 本局结算已入账时，禁止 orphan 再补入同一笔提回
          const { queryOne } = await import('../db.mjs')
          const recentSettle = await queryOne(
            `SELECT id FROM wallet_log
             WHERE user_id = ? AND type = 'game_settle'
               AND create_time >= DATE_SUB(NOW(), INTERVAL 10 MINUTE)
             ORDER BY id DESC LIMIT 1`,
            [row.userId],
          )
          if (recentSettle) {
            await markTransferCredited(row.transferNo)
            console.log('[recover-queue] outbox skip (recent settle)', row.transferNo)
            return
          }
          await creditGameRecovery(row.userId, amount, {
            uniqueId: String(row.transferNo).slice(0, 58),
            remark: `outbox补入上游提回 (${displayAmount} ${gameCurrency})`,
          })
          await markTransferCredited(row.transferNo)
        })
        console.log('[recover-queue] outbox credited', row.transferNo, amount, gameCurrency)
      } catch (err) {
        console.warn('[recover-queue] outbox credit', row.transferNo, err?.message || err)
      }
    }
  } catch (err) {
    console.warn('[recover-queue] reconcile', err?.message || err)
  }
}

/**
 * 补齐：deposit 上游已成功但 outbox 未 credited。
 * 对局中仅补标记；非对局则尝试提回上游，防胀账。
 */
async function reconcileOrphanDeposits() {
  try {
    const { listUnfinishedDeposits, markTransferCredited } = await import('./transferOutbox.mjs')
    const rows = await listUnfinishedDeposits(20)
    for (const row of rows) {
      if (!row.userId) continue
      try {
        await withUserMoneyLock(row.userId, async () => {
          const user = deps?.findUser ? await deps.findUser(row.userId) : null
          if (!user) {
            await markTransferCredited(row.transferNo)
            return
          }
          if ((Number(user.gameInPlay) || 0) >= 0.01) {
            await markTransferCredited(row.transferNo)
            return
          }
          const code = normalizeApiCode(row.apiCode || '')
          const gameCurrency = await resolveUserGameCurrency(user)
          const rec = await recoverProviderToGameWallet(user, code, { currency: gameCurrency })
          if (rec.ok || (Number(rec.upstreamRemaining) || 0) < 0.01) {
            await markTransferCredited(row.transferNo)
            console.log('[recover-queue] orphan deposit reconciled', row.transferNo)
          } else {
            scheduleUpstreamRecovery(row.userId, code || '*')
          }
        })
      } catch (err) {
        console.warn('[recover-queue] orphan deposit', row.transferNo, err?.message || err)
      }
    }
  } catch (err) {
    console.warn('[recover-queue] reconcile deposits', err?.message || err)
  }
}

// 执行上游回收
async function runRecovery(userId, row) {
  const { findUser } = deps
  let user = await findUser(userId)
  if (!user) {
    pending.delete(userId)
    return
  }

  // 对局中：宽限期内绝不结算/提回（刚进游也会入队扫其它线路，会把正在玩的钱抽走）
  if ((Number(user.gameInPlay) || 0) >= 0.01) {
    if (await isLiveInPlaySession(userId)) {
      row.nextAt = Date.now() + BASE_DELAY_MS
      return
    }
    try {
      const { exitGameSession } = await import('./game.mjs')
      const { settleGameExit } = await import('./wallet.mjs')
      const codes = [...new Set([
        ...[...row.codes].filter((c) => c !== '*').map((c) => normalizeApiCode(c)),
        normalizeApiCode(config.gameApi.defaultApiCode),
      ])]
      for (const code of codes) {
        user = await findUser(userId)
        if (!user || (Number(user.gameInPlay) || 0) < 0.01) break
        const sessionResult = await exitGameSession(user, code, { quick: true })
        if (sessionResult.sessionSettled || sessionResult.ok) {
          await settleGameExit(userId, {
            gameInPlay: sessionResult.sessionSettled ? 0 : (sessionResult.gameInPlay ?? user.gameInPlay ?? 0),
            recovered: sessionResult.creditAmount ?? sessionResult.recovered ?? 0,
            pnl: sessionResult.pnl || 0,
            sessionBaseline: sessionResult.sessionBaseline ?? user.gameInPlay ?? 0,
            uniqueId: `${userId}:rq:${code}:${Date.now()}`.slice(0, 58),
          })
        }
      }
    } catch (err) {
      console.warn('[recover-queue] settle in-play', userId, err?.message || err)
    }
    user = await findUser(userId)
    if (!user) {
      pending.delete(userId)
      return
    }
    if ((Number(user.gameInPlay) || 0) >= 0.01) {
      row.nextAt = Date.now() + BASE_DELAY_MS
      return
    }
  }

  const wantAll = row.codes.has('*')
  const codes = wantAll ? ['*'] : [...row.codes]
  const still = new Set()

  for (const code of codes) {
    user = await findUser(userId)
    if (!user) return

    if (code === '*') {
      const all = await recoverAllProviders(user, { fast: false })
      if (all.partial) still.add('*')
    } else {
      const skipCredit = (Number(user.gameInPlay) || 0) >= 0.01
      const gameCurrency = await resolveUserGameCurrency(user)
      const rec = await recoverProviderToGameWallet(user, code, { skipCredit, currency: gameCurrency })
      if (!rec.ok || (Math.floor(rec.upstreamRemaining || 0) >= 1 && !rec.dust)) still.add(code)
    }
  }

  if (still.size === 0) {
    pending.delete(userId)
    console.log('[recover-queue] cleared upstream for user', userId)
  } else {
    row.codes = still
  }

  // 入账只走 recover/outbox；这里最多清 game_in_play
  await applyRecoveredDelta(userId, 0, still.size === 0)
}

/** 进游戏前回收当前线路遗留（失败不抛错）；其它线路交给后台队列，避免启动超时 */
export async function sweepUpstreamBeforeEnter(user, preferredCode, options = {}) {
  const fast = options.fast !== false
  return withUserMoneyLock(user.id, async () => {
    const { findUser } = deps || {}
    let balance = Number(user.balance) || 0
    let gameBalance = Number(user.gameBalance) || 0
    const preferred = normalizeApiCode(preferredCode || config.gameApi.defaultApiCode)
    const allCodes = [...new Set([
      preferred,
      ...(config.gameApi.syncCodes || []).map((c) => normalizeApiCode(c)),
    ])]
    const codes = fast ? [preferred] : allCodes
    const sweepOpts = fast ? { balanceRetries: 1, balanceDelayMs: 0 } : {}
    const gameCurrency = await resolveUserGameCurrency(user)

    for (const code of codes) {
      try {
        const fresh = deps?.findUser ? await findUser(user.id) : user
        const startGame = money2(fresh?.gameBalance ?? gameBalance)
        const rec = await recoverProviderToGameWallet(
          { ...(fresh || user), balance: fresh?.balance ?? balance, gameBalance: startGame },
          code,
          { ...sweepOpts, currency: gameCurrency },
        )
        // recover 成功时已 credit；此处只读最新余额
        if (!rec.ok || (Math.floor(rec.upstreamRemaining || 0) >= 1 && !rec.dust)) {
          scheduleUpstreamRecovery(user.id, code)
        }
      } catch (err) {
        console.warn('[sweep]', code, err?.message || err)
        scheduleUpstreamRecovery(user.id, code)
      }
    }

    if (fast) {
      for (const code of allCodes) {
        if (code !== preferred) scheduleUpstreamRecovery(user.id, code)
      }
    }

    const latest = deps?.findUser ? await findUser(user.id) : null
    if (latest) {
      balance = Number(latest.balance) || balance
      gameBalance = Number(latest.gameBalance) || gameBalance
    }

    return { balance, gameBalance }
  })
}
