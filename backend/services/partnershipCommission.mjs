import { getCachedPartnershipSettings } from './partnershipSettings.mjs'

export function getCommissionTiers() {
  return getCachedPartnershipSettings().tiers.map((t) => ({
    profitMin: t.profitMin,
    profitMax: t.profitMax,
    membersMin: t.members,
    rate: t.rate,
  }))
}

export function getActiveRechargeMin() {
  return getCachedPartnershipSettings().activeRechargeMin
}

export function getActiveBetMin() {
  return getCachedPartnershipSettings().activeBetMin
}

export function getMinActiveForPayout() {
  return getCachedPartnershipSettings().minActiveForPayout
}

export function getMinPayoutAmount() {
  return getCachedPartnershipSettings().minPayoutAmount
}

/** @deprecated 使用 getActiveRechargeMin() */
export const ACTIVE_RECHARGE_MIN = 1000
/** @deprecated 使用 getActiveBetMin() */
export const ACTIVE_BET_MIN = 3000
/** @deprecated 使用 getMinActiveForPayout() */
export const MIN_ACTIVE_FOR_PAYOUT = 5
/** @deprecated 使用 getMinPayoutAmount() */
export const MIN_PAYOUT_AMOUNT = 100

/** 兼容旧引用 */
export const COMMISSION_TIERS = getCommissionTiers()

export function round2(n) {
  return Math.round((Number(n) || 0) * 100) / 100
}

export function isActiveMember(monthRecharge = 0, monthBet = 0) {
  return monthRecharge > getActiveRechargeMin() || monthBet > getActiveBetMin()
}

/**
 * 根据本月净盈利与有效会员数匹配佣金档位（取满足条件的最高档）
 */
export function resolveCommissionTier(netProfit, activeMembers) {
  const tiers = getCommissionTiers()
  const minActive = getMinActiveForPayout()
  const profit = Number(netProfit) || 0
  const active = Number(activeMembers) || 0

  if (profit < 1 || active < minActive) {
    return { profitMin: 0, profitMax: null, membersMin: minActive, rate: 0 }
  }

  for (let i = tiers.length - 1; i >= 0; i -= 1) {
    const tier = tiers[i]
    if (active < tier.membersMin) continue
    if (profit < tier.profitMin) continue
    if (tier.profitMax != null && profit > tier.profitMax) continue
    return tier
  }

  return { profitMin: 0, profitMax: null, membersMin: minActive, rate: 0 }
}

/**
 * 本月净盈利 = 总输赢 − 优惠活动 − 返水 − 代理红利 − 邀请好友 − 平台费 − 资金费
 */
export function computeNetProfit({
  totalWinLoss = 0,
  promoAmount = 0,
  rebateAmount = 0,
  supportBonus = 0,
  inviteBonus = 0,
  platformFee = 0,
  fundFee = 0,
} = {}) {
  return round2(
    totalWinLoss
    - promoAmount
    - rebateAmount
    - supportBonus
    - inviteBonus
    - platformFee
    - fundFee,
  )
}

/**
 * 本月佣金 = (本月净盈利 + 上月结余) × 佣金比例
 */
export function computeMonthlyCommission(netProfit, lastMonthBalance, ratePct, activeMembers) {
  const base = round2(netProfit + lastMonthBalance)
  const rate = Number(ratePct) || 0
  const active = Number(activeMembers) || 0
  const minActive = getMinActiveForPayout()
  const minPayout = getMinPayoutAmount()

  if (active < minActive) {
    return {
      commission: 0,
      carryover: base < 0 ? base : 0,
      eligible: false,
      base,
    }
  }

  if (base <= 0) {
    return {
      commission: 0,
      carryover: base,
      eligible: true,
      base,
    }
  }

  const commission = round2(base * rate / 100)
  return {
    commission: commission >= minPayout ? commission : 0,
    carryover: commission > 0 && commission < minPayout ? base : 0,
    eligible: true,
    base,
    belowMinPayout: commission > 0 && commission < minPayout,
  }
}

/** @deprecated 合营改为按月净盈利阶梯结算 */
export const COMMISSION_RATE = (getCommissionTiers()[0]?.rate ?? 35) / 100
