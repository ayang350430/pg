import { query, queryOne } from '../../db.mjs'
import { getReferralTeam, resolveTeamRootUserId } from '../referral.mjs'
import { findUser } from '../users.mjs'
import { listDepositOrders } from '../payment.mjs'

export async function getAdminTeam(admin, query = {}) {
  const userId = await resolveTeamRootUserId(admin, query.userId)
  if (!userId) {
    const hasBound = Array.isArray(admin.linkedUserIds) && admin.linkedUserIds.length
    if (admin.role !== 'admin' && query.userId && hasBound) {
      return { ok: false, message: '无权查看该用户的团队，请只选择已绑定的一级代理 ID' }
    }
    return { ok: false, message: '请绑定前台用户 ID（多个用逗号分隔），或在查询参数中指定 userId' }
  }
  const user = await findUser(userId)
  if (!user) return { ok: false, message: '前台用户不存在' }
  const team = await getReferralTeam(userId)
  return { ok: true, data: team }
}

/** 管理员搜索可查看团队的用户（分页，避免一次拉全表） */
export async function searchTeamRoots(q = '', { page = 1, pageSize = 20 } = {}) {
  const kw = String(q || '').trim()
  const size = Math.min(50, Math.max(10, parseInt(pageSize, 10) || 20))
  const pg = Math.max(1, parseInt(page, 10) || 1)
  let where = 'WHERE enabled = 1'
  const params = []
  if (kw) {
    where += ' AND (username LIKE ? OR invite_code LIKE ? OR CAST(id AS CHAR) LIKE ?)'
    const like = `%${kw}%`
    params.push(like, like, like)
  }
  const totalRow = await queryOne(`SELECT COUNT(*) AS n FROM users ${where}`, params)
  const total = Number(totalRow?.n) || 0
  const totalPages = Math.max(1, Math.ceil(total / size) || 1)
  const pageClamped = Math.min(pg, totalPages)
  const offset = (pageClamped - 1) * size
  const rows = await query(
    `SELECT id, username, invite_code, total_recharge, total_bet, balance
     FROM users ${where}
     ORDER BY id DESC LIMIT ${size} OFFSET ${offset}`,
    params,
  )
  const items = rows.map((r) => ({
    id: Number(r.id),
    username: r.username,
    inviteCode: r.invite_code,
    totalRecharge: Number(r.total_recharge) || 0,
    totalBet: Number(r.total_bet) || 0,
    balance: Number(r.balance) || 0,
  }))
  return {
    items,
    total,
    page: pageClamped,
    pageSize: size,
    totalPages,
    hasMore: pageClamped < totalPages,
  }
}

function collectTeamUserIds(team) {
  const ids = []
  const rootId = Number(team?.root?.userId || team?.root?.id)
  if (rootId) ids.push(rootId)
  for (const key of ['tier1', 'tier2', 'tier3']) {
    for (const member of team?.[key]?.members || []) {
      const id = Number(member.userId || member.id)
      if (id) ids.push(id)
    }
  }
  return [...new Set(ids)]
}

export async function listAdminTeamDeposits(admin, query = {}) {
  const result = await getAdminTeam(admin, query)
  if (!result.ok) return result
  const userIds = collectTeamUserIds(result.data)
  if (!userIds.length) return { ok: true, data: [] }
  const items = await listDepositOrders({ userIds, limit: 40, offset: 0 })
  return { ok: true, data: items }
}
