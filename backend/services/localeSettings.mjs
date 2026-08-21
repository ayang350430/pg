import { queryOne, execute } from '../db.mjs'

// 语言目录
export const LOCALE_CATALOG = [
  { code: 'pt-BR', label: 'Português (Brasil)' },
  { code: 'zh-CN', label: '简体中文' },
  { code: 'en-US', label: 'English' },
]

// 默认语言配置
export const DEFAULT_LOCALE_CONFIG = {
  defaultLocale: 'zh-CN',
  enabled: {
    'pt-BR': true,
    'zh-CN': true,
    'en-US': true,
  },
}

const SETTING_KEY = 'locales'

// 规范化配置
function normalizeConfig(raw) {
  const base = { ...DEFAULT_LOCALE_CONFIG, enabled: { ...DEFAULT_LOCALE_CONFIG.enabled } }
  if (!raw || typeof raw !== 'object') return base

  const enabled = { ...base.enabled }
  for (const item of LOCALE_CATALOG) {
    if (raw.enabled && raw.enabled[item.code] !== undefined) {
      enabled[item.code] = !!raw.enabled[item.code]
    }
  }

  const enabledCodes = LOCALE_CATALOG.filter((l) => enabled[l.code]).map((l) => l.code)
  let defaultLocale = raw.defaultLocale || base.defaultLocale
  if (!enabledCodes.includes(defaultLocale)) {
    defaultLocale = enabledCodes[0] || 'zh-CN'
  }
  if (!enabledCodes.length) {
    enabled['zh-CN'] = true
    defaultLocale = 'zh-CN'
  }

  return { defaultLocale, enabled }
}

// 获取语言配置
export async function getLocaleConfig() {
  const row = await queryOne('SELECT setting_value FROM site_settings WHERE setting_key = ?', [SETTING_KEY])
  let raw = row?.setting_value
  if (typeof raw === 'string') {
    try { raw = JSON.parse(raw) } catch { raw = null }
  }
  return normalizeConfig(raw)
}

// 保存语言配置
export async function saveLocaleConfig(config) {
  const normalized = normalizeConfig(config)
  const existing = await queryOne('SELECT setting_key FROM site_settings WHERE setting_key = ?', [SETTING_KEY])
  const json = JSON.stringify(normalized)
  if (existing) {
    await execute('UPDATE site_settings SET setting_value = ? WHERE setting_key = ?', [json, SETTING_KEY])
  } else {
    await execute('INSERT INTO site_settings (setting_key, setting_value) VALUES (?, ?)', [SETTING_KEY, json])
  }
  return normalized
}

// 确保语言配置
export async function ensureLocaleSettings() {
  const row = await queryOne('SELECT setting_key FROM site_settings WHERE setting_key = ?', [SETTING_KEY])
  if (!row) {
    await saveLocaleConfig(DEFAULT_LOCALE_CONFIG)
    return
  }
  const current = await getLocaleConfig()
  let changed = false
  const enabled = { ...current.enabled }
  for (const item of LOCALE_CATALOG) {
    if (enabled[item.code] === undefined) {
      enabled[item.code] = DEFAULT_LOCALE_CONFIG.enabled[item.code] ?? true
      changed = true
    }
  }
  if (changed) {
    await saveLocaleConfig({ defaultLocale: current.defaultLocale, enabled })
  }
}

// 转换为公共语言配置
export function toPublicLocaleConfig(config) {
  const enabledLocales = LOCALE_CATALOG.filter((l) => config.enabled[l.code]).map((l) => l.code)
  return {
    defaultLocale: config.defaultLocale,
    enabledLocales,
    languages: LOCALE_CATALOG.map((l) => ({
      code: l.code,
      label: l.label,
      enabled: !!config.enabled[l.code],
    })),
  }
}

// 转换为管理员语言配置
export function toAdminLocaleConfig(config) {
  return {
    defaultLocale: config.defaultLocale,
    enabled: config.enabled,
    languages: LOCALE_CATALOG.map((l) => ({
      code: l.code,
      label: l.label,
      enabled: !!config.enabled[l.code],
    })),
  }
}
