import { ref, computed } from 'vue'

const STORAGE_KEY = 'pg_admin_theme'
const theme = ref('dark')

try {
  const saved = localStorage.getItem(STORAGE_KEY)
  if (saved === 'light' || saved === 'dark') theme.value = saved
} catch { /* ignore */ }

/** 仅后台使用，不影响前台 */
export function useAdminTheme() {
  const isDark = computed(() => theme.value === 'dark')
  const shellClass = computed(() => `admin-shell--${theme.value}`)

  function setTheme(mode) {
    if (mode !== 'light' && mode !== 'dark') return
    theme.value = mode
    try { localStorage.setItem(STORAGE_KEY, mode) } catch { /* ignore */ }
  }

  function toggleTheme() {
    setTheme(theme.value === 'dark' ? 'light' : 'dark')
  }

  return { theme, isDark, shellClass, setTheme, toggleTheme }
}
