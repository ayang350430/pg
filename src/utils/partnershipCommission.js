import { partnershipCommissionTiers as DEFAULT_TIERS } from '@/data/partnershipPlan'

export function buildCommissionRateRange(tiers = DEFAULT_TIERS) {
  const list = Array.isArray(tiers) && tiers.length ? tiers : DEFAULT_TIERS
  const min = list[0]?.rate ?? 35
  const max = list[list.length - 1]?.rate ?? 70
  return `${min}%-${max}%`
}

/** 静态默认区间（未加载远程配置时的兜底） */
export const COMMISSION_RATE_RANGE = buildCommissionRateRange(DEFAULT_TIERS)

/** 旧版一级 5% 充值返佣（已废弃，不应再展示为当前档位） */
const LEGACY_TIER1_RATE_PCT = 5

export function commissionRatePct(earnings) {
  if (!earnings) return 0
  const pctField = Number(earnings.commissionRatePct)
  if (Number.isFinite(pctField) && pctField > 0) return pctField
  const rate = Number(earnings.commissionRate) || 0
  const pct = rate > 1 ? Math.round(rate) : Math.round(rate * 100)
  if (pct <= LEGACY_TIER1_RATE_PCT) return 0
  return pct
}

/** 当前档位比例；未达档时返回阶梯区间 */
export function formatCommissionRateLabel(earnings, rateRange = COMMISSION_RATE_RANGE) {
  const pct = commissionRatePct(earnings)
  return pct > 0 ? `${pct}%` : rateRange
}

export {
  DEFAULT_TIERS as partnershipCommissionTiers,
  DEFAULT_TIERS,
}

export const COMMISSION_MIN_RATE = DEFAULT_TIERS[0]?.rate ?? 35
export const COMMISSION_MAX_RATE = DEFAULT_TIERS[DEFAULT_TIERS.length - 1]?.rate ?? 70
