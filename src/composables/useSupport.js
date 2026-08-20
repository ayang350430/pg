import { ref } from 'vue'
import { useSupportStore } from '@/stores/supportConfig'
import { useAuthStore } from '@/stores'
import { openLogin } from '@/composables/useAuthModal'

const chooserOpen = ref(false)
const chatOpen = ref(false)
const pendingDeposit = ref(null)

// 使用支持UI
export function useSupportUi() {
  return { chooserOpen, chatOpen, pendingDeposit }
}

/** 充值页点充值：打开在线客服并自动走发码流程 */
export function openSupportDeposit(payload) {
  pendingDeposit.value = {
    amountCny: Number(payload?.amountCny) || 0,
    channel: payload?.channel || 'wechat',
    gift: Number(payload?.gift) || 0,
  }
  openOnlineSupport()
}

/**
 * 统一客服入口：先刷新配置，再按通道决定
 * - 飞机 + 在线都开 → 选择面板
 * - 仅在线 → 聊天窗
 * - 仅飞机 → Telegram
 */
export async function openCustomerSupport(fallbackRouter) {
  const support = useSupportStore()
  try {
    await support.ensureConfig()
  } catch {
    /* ensureConfig 内部已吞错 */
  }

  const tg = support.telegramEnabled && !!support.telegramUrl
  const online = support.onlineChatEnabled === true

  if (tg && online) {
    chooserOpen.value = true
    return
  }
  if (online) {
    openOnlineSupport()
    return
  }
  if (tg && support.openTelegram()) return
  if (fallbackRouter) fallbackRouter.push('/cms/1')
  else window.location.href = '/cms/1'
}

// 打开在线客服
export function openOnlineSupport() {
  const auth = useAuthStore()
  if (!auth.isLoggedIn) {
    openLogin('login', '登录后可使用在线客服')
    return
  }
  chooserOpen.value = false
  chatOpen.value = true
}

// 打开Telegram客服
export function openTelegramSupport() {
  const support = useSupportStore()
  chooserOpen.value = false
  if (!support.openTelegram()) {
    window.location.href = '/cms/1'
  }
}

export function closeSupportChat() {
  chatOpen.value = false
}
