import { ref, computed } from 'vue'

const STORAGE_KEY = 'pg_app_theme'
export const appTheme = ref('light')

function applyAppTheme(mode) {
  const root = document.documentElement
  root.setAttribute('data-theme', mode)
  root.style.colorScheme = mode
  const meta = document.querySelector('meta[name="theme-color"]')
  if (meta) meta.setAttribute('content', mode === 'dark' ? '#121212' : '#ffffff')
}

export function initAppTheme() {
  const saved = localStorage.getItem(STORAGE_KEY)
  if (saved === 'dark' || saved === 'light') appTheme.value = saved
  applyAppTheme(appTheme.value)
}

export function setAppTheme(mode) {
  if (mode !== 'light' && mode !== 'dark') return
  appTheme.value = mode
  localStorage.setItem(STORAGE_KEY, mode)
  applyAppTheme(mode)
}

export function useAppTheme() {
  const isDark = computed(() => appTheme.value === 'dark')
  return { appTheme, isDark, setAppTheme }
}
