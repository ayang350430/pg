import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import api from '@/api'
import { LANGUAGES } from '@/i18n/localeStorage'
import { setLocale, isLocaleManual } from '@/composables/useLocale'
import { LOCALE_KEY, DEFAULT_LOCALE } from '@/i18n/localeStorage'

const ALL_CODES = LANGUAGES.map((l) => l.id)

function resolveEnabledLocales(data) {
  const fromList = Array.isArray(data?.enabledLocales) ? data.enabledLocales.map(String) : []
  const fromFlags = Array.isArray(data?.languages)
    ? data.languages.filter((l) => l?.enabled === true).map((l) => String(l.code || l.id || ''))
    : []
  const fromObj = data?.enabled && typeof data.enabled === 'object' && !Array.isArray(data.enabled)
    ? Object.keys(data.enabled).filter((k) => data.enabled[k])
    : []
  const raw = fromList.length ? fromList : (fromFlags.length ? fromFlags : fromObj)
  const next = ALL_CODES.filter((id) => raw.includes(id))
  return next.length ? next : ALL_CODES
}

export const useLocaleConfigStore = defineStore('localeConfig', () => {
  const defaultLocale = ref(DEFAULT_LOCALE)
  const enabledLocales = ref([...ALL_CODES])
  const loaded = ref(false)

  const enabledLanguages = computed(() =>
    LANGUAGES.filter((l) => enabledLocales.value.includes(l.id)),
  )

  function applyUserLocale() {
    const saved = localStorage.getItem(LOCALE_KEY)
    const allowed = enabledLocales.value

    if (isLocaleManual() && saved && allowed.includes(saved)) {
      setLocale(saved, { manual: true })
      return
    }

    if (allowed.includes(defaultLocale.value)) {
      setLocale(defaultLocale.value, { manual: false })
    } else if (allowed[0]) {
      setLocale(allowed[0], { manual: false })
    }
  }

  async function fetchConfig({ apply = true } = {}) {
    try {
      const res = await api.getLocaleConfig()
      defaultLocale.value = res.data?.defaultLocale || DEFAULT_LOCALE
      enabledLocales.value = resolveEnabledLocales(res.data)
    } catch {
      defaultLocale.value = DEFAULT_LOCALE
      enabledLocales.value = [...ALL_CODES]
    }
    loaded.value = true
    if (apply) applyUserLocale()
  }

  function isLocaleEnabled(code) {
    return enabledLocales.value.includes(code)
  }

  return {
    defaultLocale,
    enabledLocales,
    enabledLanguages,
    loaded,
    fetchConfig,
    applyUserLocale,
    isLocaleEnabled,
  }
})
