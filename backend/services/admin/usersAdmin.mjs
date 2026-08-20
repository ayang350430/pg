import { query, execute } from '../../db.mjs'
import { findUser, updateUser } from '../users.mjs'
import { getVipLevels } from '../vip.mjs'
import { insertTransaction } from '../payment.mjs'
import { adjustWallet, WalletError } from '../wallet.mjs'
import {
  getPresenceStats,
  listActiveSessions,
  mergeUserPresence,
} from '../presence.mjs'

// 确保用户表结构
export async function ensureUserSchema() {
  try {
    await query('SELECT enabled FROM users LIMIT 1')
  } catch {
    await execute('ALTER TABLE users ADD COLUMN enabled TINYINT(1) NOT NULL DEFAULT 1')
  }
  try {
    await query('SELECT upstream_ready FROM users LIMIT 1')
  } catch {
    await execute('ALTER TABLE users ADD COLUMN upstream_ready TINYINT(1) NOT NULL DEFAULT 0')
    await execute('UPDATE users SET upstream_ready = 1 WHERE total_bet > 0 OR game_balance > 0')
  }
  try {
    await query('SELECT game_in_play FROM users LIMIT 1')
  } catch {
    await execute('ALTER TABLE users ADD COLUMN game_in_play DECIMAL(12,2) NOT NULL DEFAULT 0 COMMENT "本局已转入上游的锁定金额"')
  }
  try {
    await query('SELECT gift_balance FROM users LIMIT 1')
  } catch {
    await execute('ALTER TABLE users ADD COLUMN gift_balance DECIMAL(12,2) NOT NULL DEFAULT 0 COMMENT "赠送金额(不可提现)"')
    await execute(`
      UPDATE users u SET gift_balance = LEAST(
        u.balance,
        COALESCE((
          SELECT SUM(gift_brl) FROM deposit_orders
          WHERE user_id = u.id AND status = 'completed'
        ), 0)
      )
    `)
  }
  try {
    await query('SELECT avatar FROM users LIMIT 1')
  } catch {
    await execute("ALTER TABLE users ADD COLUMN avatar VARCHAR(512) NOT NULL DEFAULT '' COMMENT '用户头像URL'")
  }
  try {
    await query('SELECT uid FROM users LIMIT 1')
  } catch {
    await execute("ALTER TABLE users ADD COLUMN uid VARCHAR(6) NOT NULL DEFAULT '' COMMENT '对外6位用户编号'")
  }
  try {
    const { backfillMissingUids } = await import('../users.mjs')
    await backfillMissingUids()
  } catch (err) {
    console.warn('[schema] backfill uid failed:', err.message)
  }
  try {
    await execute('CREATE UNIQUE INDEX uk_users_uid ON users (uid)')
  } catch { /* already exists or empty dup mid-migrate */ }
  try {
    const cols = await query(
      `SELECT COLUMN_TYPE AS t FROM information_schema.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'transactions' AND COLUMN_NAME = 'type'`,
    )
    const colType = String(cols[0]?.t || '')
    if (colType.toLowerCase().startsWith('enum')) {
      await execute("ALTER TABLE transactions MODIFY COLUMN type VARCHAR(32) NOT NULL DEFAULT 'deposit'")
    }
  } catch { /* ignore */ }
}

// 映射用户行
function mapUserRow(row, vipMap) {
  const base = mergeUserPresence(row, vipMap[row.vip_level] || 'Bronze')
  return {
    ...base,
    uid: row.uid || '',
    enabled: row.enabled === undefined || row.enabled === null ? true : !!row.enabled,
    banned: row.enabled === 0 || row.enabled === false,
    upstreamReady: row.upstream_ready === 1 || row.upstream_ready === true,
  }
}

// 列出用户监控（支持分页；在线优先排序后切片）
export async function listUsersMonitor({
  onlineOnly = false,
  q = '',
  page = 1,
  pageSize = 20,
} = {}) {
  const vipLevels = await getVipLevels()
  const vipMap = Object.fromEntries(vipLevels.map((v) => [v.level, v.name]))

  const keyword = String(q || '').trim()
  let rows
  if (keyword) {
    const like = `%${keyword}%`
    rows = await query(
      `SELECT id, uid, username, phone, vip_level, balance, game_balance, gift_balance, game_in_play,
              total_recharge, member_since, enabled, upstream_ready
       FROM users
       WHERE username LIKE ? OR phone LIKE ? OR CAST(id AS CHAR) LIKE ? OR uid LIKE ?
       ORDER BY id DESC`,
      [like, like, like, like],
    )
  } else {
    rows = await query(
      `SELECT id, uid, username, phone, vip_level, balance, game_balance, gift_balance, game_in_play,
              total_recharge, member_since, enabled, upstream_ready
       FROM users ORDER BY id DESC`,
    )
  }

  let items = rows.map((row) => mapUserRow(row, vipMap))

  if (onlineOnly) items = items.filter((u) => u.online)

  items.sort((a, b) => {
    if (a.online !== b.online) return a.online ? -1 : 1
    return (b.lastSeen || 0) - (a.lastSeen || 0)
  })

  const total = items.length
  const size = Math.min(100, Math.max(5, Number(pageSize) || 20))
  const totalPages = Math.max(1, Math.ceil(total / size) || 1)
  const currentPage = Math.min(totalPages, Math.max(1, Number(page) || 1))
  const offset = (currentPage - 1) * size
  const pageItems = items.slice(offset, offset + size)

  const stats = getPresenceStats()
  const guestSessions = listActiveSessions()
    .filter((s) => !s.userId)
    .map((s) => ({
      clientId: s.clientId,
      username: '访客',
      online: true,
      pageLabel: s.pageLabel,
      path: s.path,
      action: s.action,
      lastSeen: s.lastSeen,
      ip: s.ip,
    }))

  const allCount = await query('SELECT COUNT(*) AS c FROM users')

  return {
    items: pageItems,
    total,
    page: currentPage,
    pageSize: size,
    totalPages,
    stats: {
      ...stats,
      registered: Number(allCount[0]?.c) || rows.length,
    },
    guests: guestSessions,
  }
}

// 获取用户监控
export async function getUserMonitor(userId) {
  const vipLevels = await getVipLevels()
  const vipMap = Object.fromEntries(vipLevels.map((v) => [v.level, v.name]))
  const rows = await query(
    `SELECT id, uid, username, phone, vip_level, balance, game_balance, gift_balance, game_in_play,
            total_recharge, member_since, enabled, upstream_ready
     FROM users WHERE id = ?`,
    [Number(userId)],
  )
  if (!rows[0]) return null
  return mapUserRow(rows[0], vipMap)
}

// 设置用户封禁
export async function setUserBanned(userId, banned) {
  const user = await findUser(userId)
  if (!user) return { ok: false, message: '用户不存在' }
  await updateUser(userId, { enabled: !banned })
  return { ok: true, user: await getUserMonitor(userId) }
}

// 调整用户余额
export async function adjustUserBalance(userId, { wallet = 'main', amount, memo = '' }) {
  const user = await findUser(userId)
  if (!user) return { ok: false, message: '用户不存在' }
  if (user.enabled === false) return { ok: false, message: '用户已封禁，请先解封' }

  const delta = Number(amount)
  if (!Number.isFinite(delta) || delta === 0) return { ok: false, message: '请输入有效金额' }

  const isGame = wallet === 'game'
  const uniqueId = `admin:${userId}:${Date.now()}`

  try {
    const saved = await adjustWallet(userId, {
      wallet: isGame ? 'game' : 'main',
      delta,
      uniqueId,
      remark: memo || (delta > 0 ? '管理员加款' : '管理员扣款'),
    })

    const note = memo || (delta > 0 ? '管理员加款' : '管理员扣款')
    await insertTransaction({
      id: Date.now(),
      userId: Number(userId),
      type: 'admin_adjust',
      amount: Math.abs(delta),
      netBrl: delta,
      status: 'completed',
      createdAt: new Date().toISOString().slice(0, 19).replace('T', ' '),
      fee: 0,
      payAmount: 0,
      toAddress: note.slice(0, 64),
    })

    return {
      ok: true,
      user: await getUserMonitor(userId),
      wallet: isGame ? 'game' : 'main',
      delta,
      balance: isGame ? saved.gameBalance : saved.balance,
    }
  } catch (err) {
    if (err instanceof WalletError) return { ok: false, message: err.message }
    throw err
  }
}
