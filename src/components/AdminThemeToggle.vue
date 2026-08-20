<script setup>
import { useAdminTheme } from '@/composables/useAdminTheme'

defineProps({
  float: { type: Boolean, default: false },
})

const { isDark, toggleTheme } = useAdminTheme()
</script>

<template>
  <button
    type="button"
    class="admin-theme-toggle"
    :class="{ 'admin-theme-toggle--float': float }"
    :title="isDark ? '切换到白天模式' : '切换到黑夜模式'"
    @click="toggleTheme"
  >
    <svg v-if="isDark" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
    </svg>
    <svg v-else viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
      <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
    </svg>
    {{ isDark ? '白天' : '黑夜' }}
  </button>
</template>
