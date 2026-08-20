export const LOCALE_KEY = 'pg_locale'
export const LOCALE_MANUAL_KEY = 'pg_locale_manual'
export const DEFAULT_LOCALE = 'zh-CN'

export const LANGUAGES = [
  { id: 'pt-BR', labelKey: 'language.pt' },
  { id: 'zh-CN', labelKey: 'language.zh' },
  { id: 'en-US', labelKey: 'language.en' },
]

export function isLocaleManual() {
  return localStorage.getItem(LOCALE_MANUAL_KEY) === '1'
}

export function getSavedLocale() {
  const saved = localStorage.getItem(LOCALE_KEY)
  if (saved && LANGUAGES.some((l) => l.id === saved)) return saved
  return DEFAULT_LOCALE
}
