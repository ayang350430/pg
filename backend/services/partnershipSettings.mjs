import { queryOne, execute } from '../db.mjs'

const SETTING_KEY = 'partnership_commission'

/** 默认佣金档位（与前台 partnershipPlan.js 一致） */
export const DEFAULT_PARTNERSHIP_SETTINGS = {
  tiers: [
    { profitMin: 1, profitMax: 30000, members: 5, rate: 35 },
    { profitMin: 30001, profitMax: 100000, members: 5, rate: 40 },
    { profitMin: 100001, profitMax: 300000, members: 10, rate: 45 },
    { profitMin: 300001, profitMax: 500000, members: 10, rate: 50 },
    { profitMin: 500001, profitMax: 1000000, members: 15, rate: 55 },
    { profitMin: 1000001, profitMax: 1500000, members: 15, rate: 60 },
    { profitMin: 1500001, profitMax: 3000000, members: 30, rate: 65 },
    { profitMin: 3000001, profitMax: null, members: 30, rate: 70 },
  ],
  activeRechargeMin: 1000,
  activeBetMin: 3000,
  minActiveForPayout: 5,
  minPayoutAmount: 100,
}

let cachedSettings = null

function normalizeTier(raw = {}, isLast = false) {
  let profitMax = null
  if (!isLast) {
    const profitMaxRaw = raw.profitMax
    if (profitMaxRaw != null && profitMaxRaw !== '') {
      profitMax = Math.max(0, Number(profitMaxRaw) || 0)
    }
  }

  return {
    profitMin: Math.max(0, Number(raw.profitMin) || 0),
    profitMax: isLast ? null : profitMax,
    members: Math.max(1, Number(raw.members ?? raw.membersMin) || 1),
    rate: Math.min(100, Math.max(0, Number(raw.rate) || 0)),
  }
}

export function validatePartnershipTiers(tiers) {
  if (!Array.isArray(tiers) || tiers.length === 0) {
    throw new Error('至少保留一档佣金')
  }

  const normalized = tiers.map((t, i) => normalizeTier(t, i === tiers.length - 1))
  const sorted = [...normalized].sort((a, b) => a.profitMin - b.profitMin)

  for (let i = 0; i < sorted.length; i += 1) {
    const tier = sorted[i]
    const row = i + 1
    if (tier.rate <= 0) throw new Error(`第 ${row} 档：佣金比例须大于 0`)
    if (tier.members < 1) throw new Error(`第 ${row} 档：有效会员人数须至少 1 人`)
    if (i < sorted.length - 1) {
      if (tier.profitMax == null) throw new Error(`第 ${row} 档：除最后一档外须填写净盈利上限`)
      if (tier.profitMax < tier.profitMin) throw new Error(`第 ${row} 档：净盈利上限不能小于下限`)
      const next = sorted[i + 1]
      if (next.profitMin <= tier.profitMax) {
        throw new Error(`第 ${row + 1} 档：净盈利下限应大于上一档上限`)
      }
    } else if (tier.profitMax != null && tier.profitMax < tier.profitMin) {
      throw new Error(`最后一档：净盈利上限不能小于下限`)
    }
  }

  return sorted.map((t, i) => ({
    ...t,
    profitMax: i === sorted.length - 1 ? null : t.profitMax,
  }))
}

export function normalizePartnershipSettings(raw = {}) {
  const base = DEFAULT_PARTNERSHIP_SETTINGS
  const tiersSource = Array.isArray(raw.tiers) && raw.tiers.length ? raw.tiers : base.tiers

  let tiers
  try {
    tiers = validatePartnershipTiers(tiersSource)
  } catch {
    tiers = validatePartnershipTiers(base.tiers)
  }

  return {
    tiers,
    activeRechargeMin: Math.max(0, Number(raw.activeRechargeMin ?? base.activeRechargeMin) || base.activeRechargeMin),
    activeBetMin: Math.max(0, Number(raw.activeBetMin ?? base.activeBetMin) || base.activeBetMin),
    minActiveForPayout: Math.max(1, Number(raw.minActiveForPayout ?? base.minActiveForPayout) || base.minActiveForPayout),
    minPayoutAmount: Math.max(0, Number(raw.minPayoutAmount ?? base.minPayoutAmount) || base.minPayoutAmount),
  }
}

export function applyPartnershipSettings(settings) {
  cachedSettings = normalizePartnershipSettings(settings)
  return cachedSettings
}

export function getCachedPartnershipSettings() {
  return cachedSettings || normalizePartnershipSettings(DEFAULT_PARTNERSHIP_SETTINGS)
}

export async function getPartnershipSettings() {
  const row = await queryOne('SELECT setting_value FROM site_settings WHERE setting_key = ?', [SETTING_KEY])
  let raw = row?.setting_value
  if (typeof raw === 'string') {
    try { raw = JSON.parse(raw) } catch { raw = null }
  }
  const normalized = normalizePartnershipSettings(raw && typeof raw === 'object' ? raw : DEFAULT_PARTNERSHIP_SETTINGS)
  cachedSettings = normalized
  return toAdminPartnershipSettings(normalized)
}

export async function savePartnershipSettings(body = {}) {
  const normalized = normalizePartnershipSettings({
    ...body,
    tiers: validatePartnershipTiers(body.tiers || DEFAULT_PARTNERSHIP_SETTINGS.tiers),
  })

  const payload = JSON.stringify(normalized)
  const existing = await queryOne('SELECT setting_key FROM site_settings WHERE setting_key = ?', [SETTING_KEY])
  if (existing) {
    await execute('UPDATE site_settings SET setting_value = ? WHERE setting_key = ?', [payload, SETTING_KEY])
  } else {
    await execute('INSERT INTO site_settings (setting_key, setting_value) VALUES (?, ?)', [SETTING_KEY, payload])
  }

  cachedSettings = normalized
  return toAdminPartnershipSettings(normalized)
}

export async function ensurePartnershipSettings() {
  const row = await queryOne('SELECT setting_key FROM site_settings WHERE setting_key = ?', [SETTING_KEY])
  if (!row) {
    await savePartnershipSettings(DEFAULT_PARTNERSHIP_SETTINGS)
    return
  }
  await getPartnershipSettings()
}

export function toPublicPartnershipConfig(settings) {
  const s = normalizePartnershipSettings(settings)
  const minRate = s.tiers[0]?.rate ?? 35
  const maxRate = s.tiers[s.tiers.length - 1]?.rate ?? 70
  return {
    tiers: s.tiers.map((t) => ({
      profitMin: t.profitMin,
      profitMax: t.profitMax,
      members: t.members,
      rate: t.rate,
    })),
    activeRechargeMin: s.activeRechargeMin,
    activeBetMin: s.activeBetMin,
    minActiveForPayout: s.minActiveForPayout,
    commissionRateRange: `${minRate}%-${maxRate}%`,
  }
}

export function toAdminPartnershipSettings(settings) {
  return {
    ...normalizePartnershipSettings(settings),
    ...toPublicPartnershipConfig(settings),
  }
}
