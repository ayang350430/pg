/** 默认有效会员标准（可被后台配置覆盖） */
export const ACTIVE_RECHARGE_MIN = 1000
export const ACTIVE_BET_MIN = 3000

export function isActiveMember(member, thresholds) {
  const rechargeMin = Number(thresholds?.activeRechargeMin ?? ACTIVE_RECHARGE_MIN)
  const betMin = Number(thresholds?.activeBetMin ?? ACTIVE_BET_MIN)
  const recharge = Number(member?.monthRecharge ?? member?.totalRecharge) || 0
  const bet = Number(member?.monthBet ?? member?.totalBet) || 0
  return recharge > rechargeMin || bet > betMin
}

export function allMembers(team) {
  if (!team) return []
  return [
    ...(team.tier1?.members || []),
    ...(team.tier2?.members || []),
    ...(team.tier3?.members || []),
  ]
}

/** 合营大厅 Tab：全部 / 直属(一级) / 团队(二三级) — 对应后台代理三级树 */
export function membersForTab(team, tab) {
  if (!team) return []
  if (tab === 'direct') return team.tier1?.members || []
  if (tab === 'team') {
    return [
      ...(team.tier2?.members || []),
      ...(team.tier3?.members || []),
    ]
  }
  return allMembers(team)
}

function sumField(members, field) {
  return members.reduce((s, m) => s + (Number(m[field]) || 0), 0)
}

export function statsForTab(team, tab) {
  const members = membersForTab(team, tab)
  const now = new Date()
  const monthPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`

  const totalRecharge = Math.round(sumField(members, 'totalRecharge') * 100) / 100
  const totalBet = Math.round(sumField(members, 'totalBet') * 100) / 100
  const commissionEst = Math.round(
    members.reduce((s, m) => s + (Number(m.commissionEst) || 0), 0) * 100,
  ) / 100

  return {
    count: members.length,
    totalRecharge,
    totalBet,
    totalBalance: Math.round(sumField(members, 'balance') * 100) / 100,
    commissionEst,
    firstDeposit: members.filter((m) => (Number(m.totalRecharge) || 0) > 0).length,
    monthRegister: members.filter((m) => String(m.createdAt || '').startsWith(monthPrefix)).length,
    monthActive: members.filter(isActiveMember).length,
  }
}

export function overviewForTeam(team) {
  const finance = team?.earnings?.finance
  if (finance) {
    return {
      netProfit: finance.netProfit ?? 0,
      estCommission: team?.earnings?.totalCommissionEst ?? finance.commissionAmount ?? 0,
      rebatesTotal: Number(team?.earnings?.rebatesTotal) || 0,
    }
  }
  const stats = statsForTab(team, 'all')
  const earnings = team?.earnings || {}
  const rebatesTotal = Number(earnings.rebatesTotal) || 0
  const est = Number(earnings.tier1CommissionEst) || stats.commissionEst || rebatesTotal

  return {
    netProfit: stats.totalBet - stats.totalRecharge,
    estCommission: est,
    rebatesTotal,
  }
}

export function financeForTab(team, tab) {
  if (tab === 'all' && team?.earnings?.finance) {
    const f = team.earnings.finance
    return {
      depositAmount: f.depositAmount ?? 0,
      withdrawAmount: f.withdrawAmount ?? 0,
      betTurnover: f.betTurnover ?? 0,
      totalWinLoss: f.totalWinLoss ?? 0,
      promoAmount: f.promoAmount ?? 0,
      rebateAmount: f.rebateAmount ?? 0,
      platformFee: f.platformFee ?? 0,
      fundFee: f.fundFee ?? 0,
      supportBonus: f.supportBonus ?? 0,
      commissionAmount: f.commissionAmount ?? team?.earnings?.totalCommissionEst ?? 0,
      extraBonus: f.extraBonus ?? 0,
      handlingFee: f.handlingFee ?? 0,
      lastMonthBalance: f.lastMonthBalance ?? 0,
      netProfit: f.netProfit ?? 0,
    }
  }
  const stats = statsForTab(team, tab)
  const earnings = team?.earnings || {}
  const rebatesTotal = Number(earnings.rebatesTotal) || 0
  const commissionEst = tab === 'direct'
    ? Number(earnings.tier1CommissionEst) || stats.commissionEst
    : stats.commissionEst

  return {
    depositAmount: stats.totalRecharge,
    withdrawAmount: 0,
    betTurnover: stats.totalBet,
    totalWinLoss: stats.totalBet - stats.totalRecharge,
    promoAmount: 0,
    rebateAmount: rebatesTotal,
    platformFee: 0,
    fundFee: 0,
    supportBonus: 0,
    commissionAmount: commissionEst,
    extraBonus: 0,
    handlingFee: 0,
    lastMonthBalance: 0,
    netProfit: stats.totalBet - stats.totalRecharge,
  }
}

export const tierDefs = [
  { key: 'tier1', labelKey: 'partnership.tier1', rateKey: 'partnership.tier1Rate' },
  { key: 'tier2', labelKey: 'partnership.tier2', rateKey: 'partnership.tier2Rate' },
  { key: 'tier3', labelKey: 'partnership.tier3', rateKey: 'partnership.tier3Rate' },
]

export function visibleTiers(team, tab) {
  const keys = tab === 'direct'
    ? ['tier1']
    : tab === 'team'
      ? ['tier2', 'tier3']
      : ['tier1', 'tier2', 'tier3']

  return tierDefs
    .filter((t) => keys.includes(t.key))
    .filter((t) => (team?.[t.key]?.count || 0) > 0 || (team?.[t.key]?.members?.length || 0) > 0)
}

function datePrefix(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function monthPrefix(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

/** 本月注册且达有效会员标准的下级 */
export function monthNewValidMembers(members, thresholds) {
  const month = monthPrefix()
  return members.filter((m) => (
    String(m.createdAt || '').startsWith(month) && isActiveMember(m, thresholds)
  ))
}

/** 会员页「下级概览」统计（优先用后端返回的 monthRecharge / monthBet） */
export function memberOverviewForTab(team, tab) {
  const members = membersForTab(team, tab)
  const month = monthPrefix()
  const today = datePrefix()

  const monthRegistered = members.filter((m) => String(m.createdAt || '').startsWith(month))
  const todayRegistered = members.filter((m) => String(m.createdAt || '').startsWith(today))

  const monthDeposit = sumField(members, 'monthRecharge') || sumField(members, 'totalRecharge')
  const todayDeposit = sumField(todayRegistered, 'monthRecharge') || sumField(todayRegistered, 'totalRecharge')

  return {
    count: members.length,
    monthRegister: monthRegistered.length,
    monthActive: members.filter(isActiveMember).length,
    monthNewValid: monthRegistered.filter((m) => isActiveMember(m)).length,
    todayRegister: todayRegistered.length,
    todayActive: todayRegistered.filter(isActiveMember).length,
    monthDeposit: Math.round(monthDeposit * 100) / 100,
    todayDeposit: Math.round(todayDeposit * 100) / 100,
  }
}
