import { query } from '../../db.mjs'
import { getReferralTeam, resolveTeamRootUserId } from '../referral.mjs'
import { findUser } from '../users.mjs'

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

/** 管理员搜索可查看团队的用户 */
export async function searchTeamRoots(q = '') {
  const kw = String(q || '').trim()
  let sql = `SELECT id, username, invite_code, total_recharge, total_bet, balance
             FROM users WHERE enabled = 1`
  const params = []
  if (kw) {
    sql += ' AND (username LIKE ? OR invite_code LIKE ? OR CAST(id AS CHAR) LIKE ?)'
    const like = `%${kw}%`
    params.push(like, like, like)
  }
  sql += ' ORDER BY id DESC LIMIT 50'
  const rows = await query(sql, params)
  return rows.map((r) => ({
    id: Number(r.id),
    username: r.username,
    inviteCode: r.invite_code,
    totalRecharge: Number(r.total_recharge) || 0,
    totalBet: Number(r.total_bet) || 0,
    balance: Number(r.balance) || 0,
  }))
}
