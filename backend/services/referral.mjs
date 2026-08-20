import { query, execute } from '../db.mjs'
import { findUser, findUserByUsername, findUserByInviteCode, updateUser } from './users.mjs'
import { getRebates } from './content.mjs'
import { COMMISSION_RATE } from './partnershipCommission.mjs'
import { computePartnershipSnapshot, loadMonthlyMemberStats } from './partnershipStats.mjs'
import { toPublicPartnershipConfig, getCachedPartnershipSettings } from './partnershipSettings.mjs'

export { COMMISSION_RATE }

function formatDate(row) {
  const raw = row.member_since || row.created_at
  if (!raw) return ''
  if (raw instanceof Date) return raw.toISOString().slice(0, 10)
  return String(raw).slice(0, 10)
}

function memberRow(row, tier = 1, monthStats = null) {
  const monthRecharge = monthStats?.monthRecharge ?? 0
  const monthBet = monthStats?.monthBet ?? 0
  const playerNetWin = monthStats?.playerNetWin ?? 0

  return {
    userId: Number(row.id),
    username: row.username,
    phone: row.phone || '',
    tier,
    totalRecharge: Number(row.total_recharge) || 0,
    totalBet: Number(row.total_bet) || 0,
    balance: Number(row.balance) || 0,
    inviteCode: row.invite_code || '',
    createdAt: formatDate(row),
    monthRecharge,
    monthBet,
    monthNetWin: playerNetWin,
    commissionEst: 0,
  }
}

function tierStats(members) {
  return {
    count: members.length,
    totalRecharge: Math.round(members.reduce((s, m) => s + (m.totalRecharge || 0), 0) * 100) / 100,
    totalBet: Math.round(members.reduce((s, m) => s + (m.totalBet || 0), 0) * 100) / 100,
    totalBalance: Math.round(members.reduce((s, m) => s + (m.balance || 0), 0) * 100) / 100,
    commissionEst: 0,
  }
}

async function loadReferralGraph() {
  const rows = await query(
    `SELECT id, username, phone, referrer_id, total_recharge, total_bet, balance,
            invite_code, member_since, created_at
     FROM users WHERE enabled = 1`,
  )
  const byReferrer = new Map()
  for (const row of rows) {
    const rid = row.referrer_id ? Number(row.referrer_id) : null
    if (!rid) continue
    if (!byReferrer.has(rid)) byReferrer.set(rid, [])
    byReferrer.get(rid).push(row)
  }
  return { rows, byReferrer }
}

function collectTiers(rootUserId, byReferrer, monthStatsMap, maxLevel = 3) {
  const tiers = []
  let parentIds = [Number(rootUserId)]
  for (let level = 0; level < maxLevel; level += 1) {
    const members = []
    const nextIds = []
    for (const pid of parentIds) {
      for (const row of byReferrer.get(pid) || []) {
        members.push(memberRow(row, level + 1, monthStatsMap.get(Number(row.id))))
        nextIds.push(Number(row.id))
      }
    }
    tiers.push(members)
    parentIds = nextIds
  }
  return tiers
}

// 注册推荐
export async function registerReferral(newUser, invitationCode) {
  if (!invitationCode) return
  const referrer = await findUserByInviteCode(invitationCode)
  if (!referrer) return
  await execute(
    `INSERT INTO referrals (id, user_id, referrer_id, tier, username, phone, total_recharge, total_bet, created_at)
     VALUES (?, ?, ?, 1, ?, ?, 0, 0, ?)`,
    [
      Date.now(),
      newUser.id,
      referrer.id,
      newUser.username,
      newUser.phone || '',
      new Date().toISOString().slice(0, 10),
    ],
  ).catch(() => {})
  await updateUser(newUser.id, { referrerId: referrer.id })
}

/** 用户充值：仅更新 referrals 累计，合营佣金按月净盈利阶梯结算（见 partnershipCommission.mjs） */
export async function onUserRecharge(userId, amount) {
  const val = Number(amount) || 0
  if (val <= 0) return

  await execute(
    'UPDATE referrals SET total_recharge = total_recharge + ? WHERE user_id = ?',
    [val, userId],
  ).catch(() => {})
}

/** 用户投注流水：累计 referrals.total_bet（合营有效会员/投注门槛用） */
export async function onUserBet(userId, betAmount) {
  const val = Number(betAmount) || 0
  if (val <= 0) return
  await execute(
    'UPDATE referrals SET total_bet = total_bet + ? WHERE user_id = ?',
    [val, userId],
  ).catch(() => {})
}

/** 事务内更新 referrals.total_bet */
export async function onUserBetWithConn(conn, userId, betAmount) {
  const val = Number(betAmount) || 0
  if (val <= 0) return
  await conn.execute(
    'UPDATE referrals SET total_bet = total_bet + ? WHERE user_id = ?',
    [val, userId],
  ).catch(() => {})
}

/** 三级团队（按 users.referrer_id 链路） */
export async function getReferralTeam(userId) {
  const root = await findUser(userId)
  if (!root) {
    return emptyTeam(userId)
  }

  const { byReferrer } = await loadReferralGraph()
  const allUserIds = []
  const walkIds = [Number(userId)]
  const seen = new Set(walkIds)
  for (let depth = 0; depth < 3; depth += 1) {
    const next = []
    for (const pid of walkIds) {
      for (const row of byReferrer.get(pid) || []) {
        const id = Number(row.id)
        if (seen.has(id)) continue
        seen.add(id)
        allUserIds.push(id)
        next.push(id)
      }
    }
    walkIds.length = 0
    walkIds.push(...next)
  }

  const monthStatsMap = await loadMonthlyMemberStats(allUserIds)
  const [tier1, tier2, tier3] = collectTiers(userId, byReferrer, monthStatsMap, 3)
  const allMembers = [...tier1, ...tier2, ...tier3]
  const partnership = await computePartnershipSnapshot(userId, allMembers.map((m) => m.userId))

  const rebates = await getRebates(userId)
  const paidCommissions = rebates.filter((r) => /合营佣金|partnership commission/i.test(r.memo || ''))
  const rebatesTotal = Math.round(paidCommissions.reduce((s, r) => s + (r.money || 0), 0) * 100) / 100

  const tier1Stats = tierStats(tier1)
  const summaryStats = tierStats(allMembers)

  return {
    root: {
      userId: Number(root.id),
      username: root.username,
      inviteCode: root.inviteCode || '',
      phone: root.phone || '',
      totalRecharge: Number(root.totalRecharge) || 0,
      totalBet: Number(root.totalBet) || 0,
      balance: Number(root.balance) || 0,
      gameBalance: Number(root.gameBalance) || 0,
      memberSince: root.memberSince || '',
    },
    earnings: {
      commissionRate: partnership.commissionRate,
      commissionRatePct: partnership.commissionRatePct,
      tier1CommissionEst: partnership.estCommission,
      totalCommissionEst: partnership.estCommission,
      rebatesTotal,
      rebates: paidCommissions.slice(0, 100),
      activeMembers: partnership.activeMembers,
      netProfit: partnership.finance.netProfit,
      lastMonthBalance: partnership.finance.lastMonthBalance,
      carryover: partnership.carryover,
      eligible: partnership.eligible,
      periodMonth: partnership.periodMonth,
      finance: partnership.finance,
    },
    summary: {
      ...summaryStats,
      commissionEst: partnership.estCommission,
    },
    tier1: { ...tier1Stats, members: tier1 },
    tier2: { ...tierStats(tier2), members: tier2 },
    tier3: { ...tierStats(tier3), members: tier3 },
    partnershipConfig: toPublicPartnershipConfig(getCachedPartnershipSettings()),
  }
}

function emptyTeam(userId) {
  const empty = { count: 0, totalRecharge: 0, totalBet: 0, totalBalance: 0, commissionEst: 0, members: [] }
  return {
    root: {
      userId: Number(userId),
      username: '',
      inviteCode: '',
      phone: '',
      totalRecharge: 0,
      totalBet: 0,
      balance: 0,
      gameBalance: 0,
      memberSince: '',
    },
    earnings: {
      commissionRate: 0,
      commissionRatePct: 0,
      tier1CommissionEst: 0,
      totalCommissionEst: 0,
      rebatesTotal: 0,
      rebates: [],
      activeMembers: 0,
      netProfit: 0,
      lastMonthBalance: 0,
      carryover: 0,
      eligible: false,
      periodMonth: '',
      finance: null,
    },
    summary: { count: 0, totalRecharge: 0, totalBet: 0, totalBalance: 0, commissionEst: 0 },
    tier1: { ...empty },
    tier2: { ...empty },
    tier3: { ...empty },
  }
}

/** 后台代理：解析要查看团队的前台用户 ID（支持绑定多个一级代理根 ID） */
export async function resolveTeamRootUserId(admin, queryUserId) {
  if (admin.role === 'admin') {
    if (queryUserId) return Number(queryUserId)
    return null
  }

  const allowed = Array.isArray(admin.linkedUserIds) && admin.linkedUserIds.length
    ? admin.linkedUserIds.map((n) => Number(n)).filter((n) => n > 0)
    : (admin.linkedUserId ? [Number(admin.linkedUserId)] : [])

  if (queryUserId) {
    const id = Number(queryUserId)
    if (allowed.includes(id)) return id
    return null
  }

  if (allowed.length) return allowed[0]

  const byName = await findUserByUsername(admin.username)
  return byName ? Number(byName.id) : null
}
