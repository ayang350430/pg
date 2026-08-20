import { createI18n } from 'vue-i18n'
import pt from './locales/pt-BR.json'
import zh from './locales/zh-CN.json'
import en from './locales/en-US.json'
import { getSavedLocale, DEFAULT_LOCALE } from './localeStorage'

const i18n = createI18n({
  legacy: false,
  locale: getSavedLocale(),
  fallbackLocale: DEFAULT_LOCALE,
  messages: { 'pt-BR': pt, 'zh-CN': zh, 'en-US': en },
})

export default i18n
