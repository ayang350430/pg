<script setup>
import { computed, onMounted, onUnmounted, watch } from 'vue'
import { useRoute, RouterView } from 'vue-router'
import { useAuthStore, useWalletStore } from '@/stores'
import { useGameCurrencyStore } from '@/stores/gameCurrency'
import { useLocaleConfigStore } from '@/stores/localeConfig'
import { useSupportStore } from '@/stores/supportConfig'
import { pingPresenceNow } from '@/composables/usePresence'
import { startWalletPolling, stopWalletPolling, restartWalletPolling } from '@/composables/useWalletPolling'
import { useDepositResult } from '@/composables/useDepositResult'
import BottomNav from '@/components/BottomNav.vue'
import SupportFloat from '@/components/SupportFloat.vue'
import SupportChooser from '@/components/SupportChooser.vue'
import SupportChatPanel from '@/components/SupportChatPanel.vue'
import LoginModal from '@/components/LoginModal.vue'
import AppAlert from '@/components/AppAlert.vue'
import LanguagePicker from '@/components/LanguagePicker.vue'

const route = useRoute()
const auth = useAuthStore()
const wallet = useWalletStore()
const gameCurrency = useGameCurrencyStore()
const localeConfig = useLocaleConfigStore()
const supportConfig = useSupportStore()
const { startIfPending } = useDepositResult()

const hideTabbar = computed(() => {
  if (['GamePlay', 'Frame', 'SlotsLobby'].includes(route.name)) return true
  if (String(route.name || '').startsWith('Partnership')) return true
  return route.path.startsWith('/partnership')
})
const lockScroll = computed(() => ['GamePlay', 'Frame', 'SlotsLobby'].includes(route.name))
const isGame = computed(() => ['GamePlay', 'Frame'].includes(route.name))
const isHome = computed(() => route.name === 'Home')
const isEvents = computed(() => route.name === 'Events')
const isSubPage = computed(() => !hideTabbar.value && !['Home', 'Invite', 'Events', 'Vip', 'Profile'].includes(route.name))

onMounted(async () => {
  await Promise.all([
    localeConfig.fetchConfig(),
    supportConfig.fetchConfig(),
    gameCurrency.fetchLines().catch(() => {}),
  ])
  if (auth.isLoggedIn) {
    try {
      await auth.ensureSession()
      await wallet.fetchBalance()
      startWalletPolling()
      pingPresenceNow()
      startIfPending()
    } catch {
      /* 401/封禁由 axios 拦截器统一处理 */
    }
  }
  document.addEventListener('visibilitychange', onVisibilityChange)
  window.addEventListener('pageshow', onPageShow)
})

function onPageShow() {
  if (auth.isLoggedIn) startIfPending()
}

function onVisibilityChange() {
  if (document.visibilityState === 'visible') {
    supportConfig.fetchConfig()
    localeConfig.fetchConfig()
    gameCurrency.fetchLines().catch(() => {})
    if (auth.isLoggedIn) {
      auth.ensureSession().catch(() => {})
      wallet.fetchBalance(false).catch(() => {})
      startIfPending()
    }
  }
}

watch(
  () => auth.isLoggedIn,
  (loggedIn) => {
    if (loggedIn) startWalletPolling()
    else stopWalletPolling()
  },
)

watch(
  () => wallet.inGameSession,
  () => restartWalletPolling(),
)

watch(
  () => route.fullPath,
  () => {
    // 切页只打点在线，不再顺带拉配置，减轻跨境卡顿
    pingPresenceNow()
  },
)

onUnmounted(() => {
  document.removeEventListener('visibilitychange', onVisibilityChange)
  window.removeEventListener('pageshow', onPageShow)
  stopWalletPolling()
})
</script>

<template>
  <div
    class="main-layout"
    :class="{
      'main-layout--game': isGame,
      'main-layout--no-tabbar': hideTabbar,
      'main-layout--lock-scroll': lockScroll,
      'main-layout--home': isHome,
      'main-layout--events': isEvents,
      'main-layout--sub': isSubPage,
    }"
  >
    <div class="main-layout__body">
      <main class="main-layout__content">
        <RouterView />
      </main>
    </div>
    <BottomNav v-if="!hideTabbar" />
    <SupportFloat v-if="!isGame" />
    <SupportChooser />
    <SupportChatPanel />
    <LoginModal />
    <AppAlert />
    <LanguagePicker />
  </div>
</template>

<style scoped lang="scss">
.main-layout {
  min-height: 100%;
  display: flex;
  flex-direction: column;
  padding-bottom: calc(var(--bottom-nav-h) + env(safe-area-inset-bottom, 0px));
  background: var(--bg-primary);
  color: var(--text-primary);
  width: 100%;
  max-width: 100%;
  overflow-x: hidden;
  box-sizing: border-box;

  &--no-tabbar {
    padding-bottom: env(safe-area-inset-bottom, 0px);
    --bottom-nav-h: 0px;
  }

  &--game,
  &--lock-scroll {
    .main-layout__body,
    .main-layout__content {
      height: 100dvh;
      max-height: 100dvh;
      overflow: hidden;
    }
  }

  &--game {
    padding-bottom: 0;
  }

  &--home,
  &--events,
  &--sub {
    .main-layout__content {
      padding: 0;
      max-width: 100%;
    }
  }

  &--events {
    background: #1f1f24;
  }

  &__body {
    flex: 1;
    display: flex;
    width: 100%;
    margin: 0 auto;
  }

  &__content {
    flex: 1;
    min-width: 0;
    width: 100%;
    max-width: 100%;
    overflow-x: hidden;
  }
}

@media (min-width: 768px) {
  .main-layout {
    &__body,
    &__content {
      max-width: 480px;
      margin-left: auto;
      margin-right: auto;
    }
  }
}
</style>
