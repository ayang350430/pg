import { query, queryOne } from '../db.mjs'
import {
  computeMonthlyCommission,
  computeNetProfit,
  isActiveMember,
  resolveCommissionTier,
  round2,
} from './partnershipCommission.mjs'

function monthRange(yearMonth) {
  const [y, m] = yearMonth.split('-').map(Number)
  const start = `${yearMonth}-01 00:00:00`
  const end = m === 12
    ? `${y + 1}-01-01 00:00:00`
    : `${y}-${String(m + 1).padStart(2, '0')}-01 00:00:00`
  return { start, end }
}

function currentYearMonth(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

function previousYearMonth(yearMonth) {
  const [y, m] = yearMonth.split('-').map(Number)
  if (m === 1) return `${y - 1}-12`
  return `${y}-${String(m - 1).padStart(2, '0')}`
}

/** 批量加载团队成员当月充值 / 投注统计 */
export async function loadMonthlyMemberStats(userIds, yearMonth = currentYearMonth()) {
  const map = new Map()
  if (!userIds.length) return map

  const ids = [...new Set(userIds.map(Number).filter((id) => id > 0))]
  if (!ids.length) return map

  const { start, end } = monthRange(yearMonth)
  const placeholders = ids.map(() => '?').join(',')

  const depRows = await query(
    `SELECT user_id AS userId,
            COALESCE(SUM(amount_brl), 0) AS monthRecharge,
            COALESCE(SUM(gift_brl), 0) AS monthGift
     FROM deposit_orders
     WHERE status = 'completed'
       AND user_id IN (${placeholders})
       AND completed_at >= ? AND completed_at < ?
     GROUP BY user_id`,
    [...ids, start, end],
  ).catch(() => [])

  const betRows = await query(
    `SELECT user_id AS userId,
            COALESCE(SUM(bet_amount), 0) AS monthBet,
            COALESCE(SUM(net_amount), 0) AS playerNetWin
     FROM bets
     WHERE user_id IN (${placeholders})
       AND created_at >= ? AND created_at < ?
     GROUP BY user_id`,
    [...ids, start, end],
  ).catch(() => [])

  const rebateRows = await query(
    `SELECT user_id AS userId, COALESCE(SUM(money), 0) AS monthRebate
     FROM rebates
     WHERE user_id IN (${placeholders})
       AND created_at >= ? AND created_at < ?
     GROUP BY user_id`,
    [...ids, start.slice(0, 10), end.slice(0, 10)],
  ).catch(() => [])

  for (const id of ids) {
    map.set(id, {
      monthRecharge: 0,
      monthGift: 0,
      monthBet: 0,
      playerNetWin: 0,
      monthRebate: 0,
    })
  }

  for (const row of depRows) {
    const item = map.get(Number(row.userId))
    if (!item) continue
    item.monthRecharge = round2(row.monthRecharge)
    item.monthGift = round2(row.monthGift)
  }

  for (const row of betRows) {
    const item = map.get(Number(row.userId))
    if (!item) continue
    item.monthBet = round2(row.monthBet)
    item.playerNetWin = round2(row.playerNetWin)
  }

  for (const row of rebateRows) {
    const item = map.get(Number(row.userId))
    if (!item) continue
    item.monthRebate = round2(row.monthRebate)
  }

  return map
}

export async function getLastMonthCarryover(agentUserId, yearMonth = currentYearMonth()) {
  const prev = previousYearMonth(yearMonth)
  const row = await queryOne(
    `SELECT carryover_balance AS carryover
     FROM partnership_settlements
     WHERE agent_user_id = ? AND period_month = ?`,
    [Number(agentUserId), prev],
  ).catch(() => null)
  return round2(row?.carryover ?? 0)
}

/** 合营团队当月财务汇总（全部下级） */
export async function aggregateTeamFinance(memberIds, yearMonth = currentYearMonth()) {
  const stats = await loadMonthlyMemberStats(memberIds, yearMonth)

  let depositAmount = 0
  let promoAmount = 0
  let betTurnover = 0
  let playerNetWin = 0
  let rebateAmount = 0
  let activeMembers = 0

  for (const id of memberIds) {
    const s = stats.get(Number(id)) || {}
    depositAmount += s.monthRecharge || 0
    promoAmount += s.monthGift || 0
    betTurnover += s.monthBet || 0
    playerNetWin += s.playerNetWin || 0
    rebateAmount += s.monthRebate || 0
    if (isActiveMember(s.monthRecharge, s.monthBet)) activeMembers += 1
  }

  const totalWinLoss = round2(-playerNetWin)
  const platformFee = 0
  const fundFee = 0
  const supportBonus = 0
  const inviteBonus = 0

  const netProfit = computeNetProfit({
    totalWinLoss,
    promoAmount: round2(promoAmount),
    rebateAmount: round2(rebateAmount),
    supportBonus,
    inviteBonus,
    platformFee,
    fundFee,
  })

  return {
    depositAmount: round2(depositAmount),
    withdrawAmount: 0,
    betTurnover: round2(betTurnover),
    totalWinLoss,
    promoAmount: round2(promoAmount),
    rebateAmount: round2(rebateAmount),
    platformFee,
    fundFee,
    supportBonus,
    inviteBonus,
    netProfit,
    activeMembers,
    memberStats: stats,
  }
}

/** 代理合营快照：档位、预估佣金、财务字段 */
export async function computePartnershipSnapshot(agentUserId, allMemberIds, yearMonth = currentYearMonth()) {
  const finance = await aggregateTeamFinance(allMemberIds, yearMonth)
  const lastMonthBalance = await getLastMonthCarryover(agentUserId, yearMonth)
  const tier = resolveCommissionTier(finance.netProfit, finance.activeMembers)
  const payout = computeMonthlyCommission(
    finance.netProfit,
    lastMonthBalance,
    tier.rate,
    finance.activeMembers,
  )

  return {
    periodMonth: yearMonth,
    finance: {
      ...finance,
      commissionAmount: payout.commission,
      extraBonus: 0,
      handlingFee: 0,
      lastMonthBalance,
      netProfit: finance.netProfit,
    },
    tier,
    commissionRate: tier.rate / 100,
    commissionRatePct: tier.rate,
    activeMembers: finance.activeMembers,
    estCommission: payout.commission,
    carryover: payout.carryover,
    eligible: payout.eligible,
    belowMinPayout: payout.belowMinPayout ?? false,
  }
}

export { currentYearMonth, previousYearMonth }
