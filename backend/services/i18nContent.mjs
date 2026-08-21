export const LOCALE_CODES = ['pt-BR', 'zh-CN', 'en-US']

// 空I18n映射
export function emptyI18nMap() {
  return Object.fromEntries(LOCALE_CODES.map((code) => [code, '']))
}

// 解析I18n JSON
export function parseI18nJson(raw, legacy = '') {
  let map = emptyI18nMap()
  if (raw == null || raw === '') {
    if (legacy) map['zh-CN'] = String(legacy)
    return map
  }
  if (typeof raw === 'object') {
    for (const code of LOCALE_CODES) {
      if (raw[code] != null) map[code] = String(raw[code])
    }
  } else if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw)
      if (parsed && typeof parsed === 'object') {
        for (const code of LOCALE_CODES) {
          if (parsed[code] != null) map[code] = String(parsed[code])
        }
      } else if (raw.trim()) {
        map['zh-CN'] = raw
      }
    } catch {
      map['zh-CN'] = raw
    }
  }
  const hasAny = LOCALE_CODES.some((code) => String(map[code] || '').trim())
  if (!hasAny && legacy) map['zh-CN'] = String(legacy)
  return map
}

// 规范化I18n输入。未分语言的旧数据挂到中文，避免巴西葡语误用中文图/文案
export function normalizeI18nInput(raw, legacy = '') {
  const map = emptyI18nMap()
  if (raw && typeof raw === 'object') {
    for (const code of LOCALE_CODES) {
      map[code] = raw[code] != null ? String(raw[code]) : ''
    }
  }
  const hasAny = LOCALE_CODES.some((code) => map[code].trim())
  if (!hasAny && legacy) map['zh-CN'] = String(legacy)
  return map
}

// 选择I18n文本
export function pickI18nText(map, locale, legacy = '', fallbackLocales = LOCALE_CODES) {
  const source = map && typeof map === 'object' ? map : emptyI18nMap()
  const preferred = source[locale]
  if (preferred && String(preferred).trim()) return String(preferred)
  for (const code of fallbackLocales) {
    const value = source[code]
    if (value && String(value).trim()) return String(value)
  }
  return legacy ? String(legacy) : ''
}

// 从I18n获取主文本
export function primaryFromI18n(map, legacy = '') {
  return pickI18nText(map, 'pt-BR', legacy)
}

/** 当前语言是否有独立配置 */
export function hasI18nLocale(map, locale) {
  if (!map || typeof map !== 'object') return false
  const value = map[locale]
  return Boolean(value && String(value).trim())
}

/** 是否对指定语言展示（有多语言配置时仅展示已填写该语言标题的项） */
export function visibleForLocale(titleI18n, legacyTitle, locale) {
  if (titleI18n && typeof titleI18n === 'object') {
    const anyFilled = LOCALE_CODES.some((code) => hasI18nLocale(titleI18n, code))
    if (anyFilled) return hasI18nLocale(titleI18n, locale)
  }
  return Boolean(legacyTitle && String(legacyTitle).trim())
}

/** 活动已配置的语言（标题/副标题/内容任一有值） */
export function listConfiguredLocalesFromMaps(titleI18n, stubI18n, contentI18n, legacyTitle = '') {
  const codes = []
  for (const code of LOCALE_CODES) {
    const filled =
      hasI18nLocale(titleI18n, code)
      || hasI18nLocale(stubI18n, code)
      || hasI18nLocale(contentI18n, code)
    if (filled) codes.push(code)
  }
  if (!codes.length && legacyTitle && String(legacyTitle).trim()) {
    return ['pt-BR']
  }
  return codes
}

export function activityVisibleForLocaleMaps(titleI18n, stubI18n, contentI18n, legacyTitle, locale) {
  return listConfiguredLocalesFromMaps(titleI18n, stubI18n, contentI18n, legacyTitle).includes(locale)
}

// 序列化I18n
export function serializeI18n(map) {
  return JSON.stringify(normalizeI18nInput(map))
}
