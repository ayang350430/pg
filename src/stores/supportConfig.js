import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import api from '@/api'

export const useSupportStore = defineStore('support', () => {
  const enabled = ref(false)
  const telegram = ref('')
  const telegramUrl = ref('')
  const telegramEnabled = ref(false)
  const onlineChatEnabled = ref(false)
  const loaded = ref(false)
  const loading = ref(false)
  let fetchSeq = 0
  let lastFetchAt = 0

  const isActive = computed(() =>
    loaded.value && (telegramEnabled.value || onlineChatEnabled.value),
  )

  function applyConfig(data = {}) {
    telegram.value = data.telegram || ''
    telegramUrl.value = data.telegramUrl || ''
    // 兼容旧字段：没有 telegramEnabled 时用 enabled + telegramUrl
    if ('telegramEnabled' in data) {
      telegramEnabled.value = data.telegramEnabled === true
    } else {
      telegramEnabled.value = data.enabled === true && !!data.telegramUrl
    }
    onlineChatEnabled.value = data.onlineChatEnabled === true
    enabled.value = data.enabled === true || telegramEnabled.value || onlineChatEnabled.value
  }

  async function fetchConfig({ force = false } = {}) {
    if (loading.value && !force) {
      // 等待进行中的请求
      while (loading.value) {
        await new Promise((r) => setTimeout(r, 40))
      }
      return
    }
    if (!force && loaded.value && Date.now() - lastFetchAt < 15_000) return

    const seq = ++fetchSeq
    loading.value = true
    try {
      const res = await api.getSupportConfig()
      if (seq !== fetchSeq) return
      applyConfig(res.data || {})
      loaded.value = true
      lastFetchAt = Date.now()
    } catch {
      // 失败时保留上次成功配置，避免入口行为来回跳
      if (!loaded.value) {
        enabled.value = false
        telegramEnabled.value = false
        onlineChatEnabled.value = false
        loaded.value = true
      }
    } finally {
      if (seq === fetchSeq) loading.value = false
    }
  }

  async function ensureConfig() {
    // 打开客服入口时强制拉最新开关，避免后台刚关闭飞机前台仍显示
    await fetchConfig({ force: true })
  }

  function openTelegram() {
    if (!telegramEnabled.value || !telegramUrl.value) return false
    window.open(telegramUrl.value, '_blank', 'noopener,noreferrer')
    return true
  }

  return {
    enabled,
    telegram,
    telegramUrl,
    telegramEnabled,
    onlineChatEnabled,
    loaded,
    loading,
    isActive,
    fetchConfig,
    ensureConfig,
    openTelegram,
  }
})
