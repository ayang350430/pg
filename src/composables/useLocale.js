import { ref } from 'vue'
import i18n from '@/i18n'
import { LOCALE_KEY, LANGUAGES, getSavedLocale, LOCALE_MANUAL_KEY, isLocaleManual } from '@/i18n/localeStorage'

export { LOCALE_KEY, LANGUAGES, getSavedLocale, isLocaleManual }

export const languagePickerOpen = ref(false)

const HTML_LANG = { 'zh-CN': 'zh', 'pt-BR': 'pt', 'en-US': 'en' }

/** @param {string} code @param {{ manual?: boolean }} opts manual=true 表示用户主动切换，不再跟随后台默认语言 */
export function setLocale(code, { manual = true } = {}) {
  i18n.global.locale.value = code
  localStorage.setItem(LOCALE_KEY, code)
  if (manual) {
    localStorage.setItem(LOCALE_MANUAL_KEY, '1')
  } else {
    localStorage.removeItem(LOCALE_MANUAL_KEY)
  }
  document.documentElement.lang = HTML_LANG[code] || 'en'
}

export function openLanguagePicker() {
  languagePickerOpen.value = true
}

export function closeLanguagePicker() {
  languagePickerOpen.value = false
}

export function gameDisplayName(game, locale) {
  if (!game) return ''
  if (locale === 'zh-CN') return game.name
  if (locale === 'en-US') return game.nameEn || game.namePt || game.name
  return game.namePt || game.nameEn || game.name
}
