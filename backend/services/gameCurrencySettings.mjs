import { queryOne, execute } from '../db.mjs'

export const GAME_CURRENCIES = ['CNY', 'HKD', 'USD']
export const DISPLAY_CURRENCIES = ['USDT', 'CNY']
const SETTING_KEY = 'game_currency_lines'

export const DEFAULT_GAME_CURRENCY_SETTINGS = {
  displayCurrency: 'USDT',
  defaultCurrency: 'USD',
  rateFetchedAt: null,
  rateSource: '',
  lines: [
    { code: 'USD', label: '美元', enabled: true, usdtRate: 1, marketRate: 1, rateManual: false },
    { code: 'CNY', label: '人民币', enabled: true, usdtRate: 7.25, marketRate: 7.25, rateManual: false },
    { code: 'HKD', label: '港元', enabled: true, usdtRate: 7.85, marketRate: 7.85, rateManual: false },
  ],
}

/** 前台展示币种：只能是 USDT 或 CNY */
export function normalizeDisplayCurrency(raw, fallbackDefault) {
  const d = String(raw || '').toUpperCase()
  if (d === 'USDT' || d === 'USD') return 'USDT'
  if (d === 'CNY') return 'CNY'
  const def = String(fallbackDefault || '').toUpperCase()
  return def === 'CNY' ? 'CNY' : 'USDT'
}

export function displayCurrencyToGameCode(display) {
  return display === 'CNY' ? 'CNY' : 'USD'
}

export function displayCurrencyMeta(display) {
  if (display === 'CNY') {
    return { symbol: '¥', label: '人民币', unit: 'CNY' }
  }
  return { symbol: '$', label: 'USDT', unit: 'USDT' }
}

function roundRate(n) {
  return Math.round(Number(n) * 10000) / 10000
}

export function normalizeGameCurrency(code) {
  const c = String(code || 'USD').toUpperCase()
  return GAME_CURRENCIES.includes(c) ? c : 'USD'
}

function normalizeLine(raw, fallback) {
  const code = normalizeGameCurrency(raw?.code || fallback.code)
  const defaultRate = fallback.usdtRate ?? (code === 'USD' ? 1 : 1)
  const marketRateRaw = raw?.marketRate ?? fallback.marketRate ?? raw?.usdtRate ?? fallback.usdtRate ?? defaultRate
  const usdtRateRaw = raw?.usdtRate ?? fallback.usdtRate ?? marketRateRaw ?? defaultRate
  return {
    code,
    label: String(raw?.label || fallback.label || code).trim() || code,
    enabled: raw?.enabled !== false,
    usdtRate: Math.max(0.0001, roundRate(usdtRateRaw || defaultRate)),
    marketRate: Math.max(0.0001, roundRate(marketRateRaw || usdtRateRaw || defaultRate)),
    rateManual: raw?.rateManual === true,
  }
}

export function normalizeGameCurrencySettings(raw = {}) {
  const base = DEFAULT_GAME_CURRENCY_SETTINGS
  const byCode = Object.fromEntries(base.lines.map((l) => [l.code, l]))
  for (const item of raw.lines || []) {
    const code = normalizeGameCurrency(item?.code)
    byCode[code] = normalizeLine(item, byCode[code] || { code, label: code, usdtRate: 1 })
  }
  const displayCurrency = normalizeDisplayCurrency(
    raw.displayCurrency,
    raw.defaultCurrency || base.defaultCurrency,
  )
  if (displayCurrency === 'CNY' && byCode.CNY) {
    byCode.CNY = { ...byCode.CNY, enabled: true }
  }
  const defaultCurrency = displayCurrencyToGameCode(displayCurrency)
  return {
    displayCurrency,
    defaultCurrency,
    rateFetchedAt: raw.rateFetchedAt || null,
    rateSource: String(raw.rateSource || '').trim(),
    lines: GAME_CURRENCIES.map((code) => byCode[code] || normalizeLine({ code }, { code, label: code, usdtRate: 1 })),
  }
}

export async function getGameCurrencySettings() {
  const row = await queryOne('SELECT setting_value FROM site_settings WHERE setting_key = ?', [SETTING_KEY])
  let raw = row?.setting_value
  if (typeof raw === 'string') {
    try { raw = JSON.parse(raw) } catch { raw = null }
  }
  if (raw && typeof raw === 'object') return normalizeGameCurrencySettings(raw)
  return normalizeGameCurrencySettings(DEFAULT_GAME_CURRENCY_SETTINGS)
}

export function toPublicGameLines(settings) {
  const s = normalizeGameCurrencySettings(settings)
  const meta = displayCurrencyMeta(s.displayCurrency)
  const cny = s.lines.find((l) => l.code === 'CNY')
  const usdtRate = s.displayCurrency === 'CNY' ? (cny?.usdtRate || 7.25) : 1
  return {
    displayCurrency: s.displayCurrency,
    defaultCurrency: s.defaultCurrency,
    display: {
      currency: s.displayCurrency,
      ...meta,
      usdtRate,
    },
    lines: s.lines
      .filter((l) => l.enabled !== false)
      .map((l) => ({
        code: l.code,
        label: l.label,
        usdtRate: l.usdtRate,
        marketRate: l.marketRate,
        symbol: l.code === 'CNY' ? '¥' : l.code === 'HKD' ? 'HK$' : '$',
        unit: l.code,
      })),
  }
}

async function persistGameCurrencySettings(settings) {
  const normalized = normalizeGameCurrencySettings(settings)
  const payload = JSON.stringify(normalized)
  const existing = await queryOne('SELECT setting_key FROM site_settings WHERE setting_key = ?', [SETTING_KEY])
  if (existing) {
    await execute('UPDATE site_settings SET setting_value = ? WHERE setting_key = ?', [payload, SETTING_KEY])
  } else {
    await execute('INSERT INTO site_settings (setting_key, setting_value) VALUES (?, ?)', [SETTING_KEY, payload])
  }
  return normalized
}

/**
 * 保存游戏线配置。管理员改 usdtRate 视为手动锁定；取消锁定则跟随 marketRate。
 */
export async function saveGameCurrencySettings(data = {}, options = {}) {
  const current = await getGameCurrencySettings()
  const fromSync = options.fromSync === true

  const lines = GAME_CURRENCIES.map((code) => {
    const cur = current.lines.find((l) => l.code === code)
    const patch = (data.lines || []).find((l) => normalizeGameCurrency(l.code) === code) || data[code.toLowerCase()] || {}

    let rateManual = patch.rateManual != null ? patch.rateManual === true : cur.rateManual
    let marketRate = patch.marketRate != null ? roundRate(patch.marketRate) : cur.marketRate
    let usdtRate = patch.usdtRate != null ? roundRate(patch.usdtRate) : cur.usdtRate

    if (!fromSync && patch.usdtRate != null && patch.rateManual == null) {
      if (marketRate != null && Math.abs(usdtRate - marketRate) > 0.0001) {
        rateManual = true
      }
    }

    if (!rateManual && marketRate != null) {
      usdtRate = marketRate
    }

    return normalizeLine({
      ...cur,
      ...patch,
      code,
      usdtRate,
      marketRate,
      rateManual,
    }, cur || { code, label: code, usdtRate: 1 })
  })

  const displayCurrency = normalizeDisplayCurrency(
    data.displayCurrency ?? current.displayCurrency,
    data.defaultCurrency ?? current.defaultCurrency,
  )

  return persistGameCurrencySettings({
    displayCurrency,
    defaultCurrency: displayCurrencyToGameCode(displayCurrency),
    rateFetchedAt: data.rateFetchedAt ?? current.rateFetchedAt,
    rateSource: data.rateSource ?? current.rateSource,
    lines,
  })
}

export async function saveDisplayCurrency(raw) {
  return saveGameCurrencySettings({ displayCurrency: raw })
}

export function toAdminDisplayCurrency(settings) {
  const s = normalizeGameCurrencySettings(settings)
  const cny = s.lines.find((l) => l.code === 'CNY')
  return {
    displayCurrency: s.displayCurrency,
    defaultCurrency: s.defaultCurrency,
    cnyPerUsdt: cny?.usdtRate || 7.25,
  }
}

export async function ensureGameCurrencyUserColumn() {
  try {
    await execute("ALTER TABLE users ADD COLUMN game_currency VARCHAR(8) NOT NULL DEFAULT 'USD' COMMENT '游戏线货币 CNY/HKD/USD'")
  } catch (err) {
    if (!/Duplicate column/i.test(String(err?.message || err))) throw err
  }
}

export async function ensureGameCurrencySettings() {
  await ensureGameCurrencyUserColumn()
  const row = await queryOne('SELECT setting_key FROM site_settings WHERE setting_key = ?', [SETTING_KEY])
  if (!row) await persistGameCurrencySettings(DEFAULT_GAME_CURRENCY_SETTINGS)
}
