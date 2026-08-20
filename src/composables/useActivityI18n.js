const LOCALE_CODES = ['zh-CN', 'pt-BR', 'en-US']

export function emptyI18nMap() {
  return Object.fromEntries(LOCALE_CODES.map((code) => [code, '']))
}

export function normalizeI18nForm(raw) {
  const map = emptyI18nMap()
  if (raw && typeof raw === 'object') {
    for (const code of LOCALE_CODES) {
      map[code] = raw[code] != null ? String(raw[code]) : ''
    }
  }
  return map
}

export function pickI18nText(map, locale, legacy = '') {
  if (!map || typeof map !== 'object') return legacy || ''
  const preferred = map[locale]
  if (preferred && String(preferred).trim()) return String(preferred)
  for (const code of LOCALE_CODES) {
    const value = map[code]
    if (value && String(value).trim()) return String(value)
  }
  return legacy || ''
}

/** 当前语言是否有独立配置 */
export function hasI18nLocale(map, locale) {
  if (!map || typeof map !== 'object') return false
  const value = map[locale]
  return Boolean(value && String(value).trim())
}

/** 活动已配置的语言（标题/副标题/内容任一有值） */
export function listConfiguredLocales(activity) {
  if (!activity) return []
  const codes = []
  for (const code of LOCALE_CODES) {
    const filled =
      hasI18nLocale(activity.titleI18n, code)
      || hasI18nLocale(activity.subtitleI18n, code)
      || hasI18nLocale(activity.contentI18n, code)
    if (filled) codes.push(code)
  }
  if (!codes.length && activity.title && String(activity.title).trim()) {
    return ['pt-BR']
  }
  return codes
}

/** Banner 已配置的语言（标题/副标题/图片任一有值） */
export function listConfiguredBannerLocales(banner) {
  if (!banner) return []
  const codes = []
  for (const code of LOCALE_CODES) {
    const filled =
      hasI18nLocale(banner.titleI18n, code)
      || hasI18nLocale(banner.subtitleI18n, code)
      || hasI18nLocale(banner.imageI18n, code)
    if (filled) codes.push(code)
  }
  if (!codes.length) {
    const legacyImage = banner.image && String(banner.image).trim()
    const legacyTitle = banner.title && String(banner.title).trim()
    if (legacyImage || legacyTitle) return ['pt-BR']
  }
  return codes
}

/** 前台是否展示：仅显示已配置当前语言的 Banner */
export function bannerVisibleForLocale(banner, locale) {
  if (!banner) return false
  return listConfiguredBannerLocales(banner).includes(locale)
}

/** 活动主配置语言：仅一种则用它；多种时优先有标题的语言 */
export function primaryConfiguredLocale(activity, fallback = 'pt-BR') {
  const configured = listConfiguredLocales(activity)
  if (configured.length === 1) return configured[0]
  for (const code of LOCALE_CODES) {
    if (hasI18nLocale(activity.titleI18n, code)) return code
  }
  return configured[0] || fallback
}

/** 前台是否展示：仅显示已配置当前语言的活动 */
export function activityVisibleForLocale(activity, locale) {
  if (!activity) return false
  return listConfiguredLocales(activity).includes(locale)
}

/** 前台展示文案：仅取当前语言，不回退到其他语言 */
export function pickI18nTextStrict(map, locale, legacy = '') {
  if (hasI18nLocale(map, locale)) return String(map[locale]).trim()
  return legacy && String(legacy).trim() ? String(legacy).trim() : ''
}

export function activityFieldStrict(activity, field, locale) {
  if (!activity) return ''
  const i18nKey = `${field}I18n`
  return pickI18nTextStrict(activity[i18nKey], locale, activity[field] || '')
}

export function activityField(activity, field, locale) {
  if (!activity) return ''
  const i18nKey = `${field}I18n`
  return pickI18nText(activity[i18nKey], locale, activity[field] || '')
}

export function bannerField(banner, field, locale) {
  return activityField(banner, field, locale)
}

export function bannerFieldStrict(banner, field, locale) {
  if (!banner) return ''
  const i18nKey = `${field}I18n`
  const legacy = banner[field] || ''
  return pickI18nTextStrict(banner[i18nKey], locale, legacy)
}
