<script setup>
import { ref, computed, onMounted, onBeforeUnmount, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useGameStore, useWalletStore } from '@/stores'
import { useDisplayCurrency } from '@/composables/useDisplayCurrency'
import { providers as providerList } from '@/data/homeData'
import api from '@/api'

const PROVIDER_BRANDS = {
  pp: { name: 'PRAGMATIC', badge: 'PLAY', accent: '#f58220' },
  pg: { name: 'PG', badge: 'SOFT', accent: '#ff6b35' },
  jili: { name: 'JILI', badge: 'GAMES', accent: 'var(--accent-light, #9b7fe8)' },
  jdb: { name: 'JDB', badge: 'GAMING', accent: '#3498db' },
  cq9: { name: 'CQ9', badge: 'GAMING', accent: '#9b59b6' },
}

const route = useRoute()
const router = useRouter()
const { t } = useI18n()
const gameStore = useGameStore()
const wallet = useWalletStore()
const { formatUsdt } = useDisplayCurrency()

const loading = ref(true)
const gameUrl = ref('')
const gameName = ref('')
const gameProvider = ref('')
const gameIdRef = ref('')
const apiCodeRef = ref('')
const errorMsg = ref('')
const leaving = ref(false)
const progress = ref(0)
const frameReady = ref(false)
const showExitDialog = ref(false)
const sessionUniqueId = ref('')
const exitUniqueId = ref('')
const exitFired = ref(false)

let progressTimer = null

const showSplash = computed(() => {
  if (leaving.value) return true
  if (errorMsg.value) return true
  if (!gameUrl.value) return loading.value
  return !frameReady.value
})

const providerBrand = computed(() => {
  const id = String(gameProvider.value || '').toLowerCase()
  if (PROVIDER_BRANDS[id]) return PROVIDER_BRANDS[id]
  const p = providerList.find((x) => x.id === id)
  const label = p?.label || id.toUpperCase() || 'GAME'
  return { name: label, badge: 'PLAY', accent: p?.color || '#f58220' }
})

function makeSessionId(prefix) {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return `${prefix}:${crypto.randomUUID()}`
  }
  return `${prefix}:${Date.now()}:${Math.random().toString(36).slice(2, 10)}`
}

function clearFrame() {
  gameUrl.value = ''
  frameReady.value = false
}

function startProgress() {
  stopProgress()
  progress.value = 0
  progressTimer = setInterval(() => {
    const cap = gameUrl.value ? 98 : 88
    if (progress.value < cap) {
      progress.value = Math.min(cap, progress.value + Math.random() * 6 + 2)
    }
  }, 180)
}

function stopProgress() {
  if (progressTimer) {
    clearInterval(progressTimer)
    progressTimer = null
  }
}

function finishProgress() {
  progress.value = 100
  stopProgress()
}

function applyExitResult(res) {
  if (!res?.data) return
  const pnl = res.data.pnl
  let notice = res.data.notice || ''
  if (!notice && pnl != null && Math.abs(pnl) >= 0.01) {
    const gb = Math.floor(Number(res.data.gameBalance || 0))
    notice = `本局结算 ${pnl >= 0 ? '+' : ''}${formatUsdt(pnl)}，游戏钱包 ${formatUsdt(gb)}`
  }
  wallet.applyBalanceSnapshot({
    balance: res.data.balance,
    gameBalance: res.data.gameBalance || 0,
    inPlayBalance: res.data.pendingRecovery
      ? (res.data.upstreamRemaining || wallet.inPlayBalance || 0)
      : 0,
  }, { notice })
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function catchUpBalanceAfterExit(pending) {
  const waits = pending ? [600, 1600, 3200] : [400]
  for (const wait of waits) {
    await sleep(wait)
    if (wallet.inGameSession) return
    try {
      await wallet.fetchBalance(false, { recoverPg: false, spin: false })
    } catch { /* ignore */ }
  }
}

async function exitSession(options = {}) {
  if (!gameIdRef.value && !apiCodeRef.value) return true
  if (!exitUniqueId.value) exitUniqueId.value = makeSessionId('ex')
  wallet.startBalanceRefresh()
  try {
    const res = await api.exitGame(gameIdRef.value, apiCodeRef.value, {
      ...options,
      quick: true,
      uniqueId: options.uniqueId || exitUniqueId.value,
    })
    applyExitResult(res)
    catchUpBalanceAfterExit(Boolean(res?.data?.pendingRecovery)).catch(() => {})
    return true
  } catch (e) {
    console.warn('[exitGame]', e?.message || e)
    wallet.balanceNotice = '退出结算可能未完成，余额将在后台继续同步'
    catchUpBalanceAfterExit(true).catch(() => {})
    return false
  } finally {
    wallet.stopBalanceRefresh()
  }
}

function recoverSessionInBackground(options = {}) {
  if (exitFired.value) return
  exitFired.value = true
  exitSession(options).catch(() => {})
}

function onHomeClick() {
  if (leaving.value) return
  if (errorMsg.value || !gameUrl.value) {
    confirmExit()
    return
  }
  showExitDialog.value = true
}

function closeExitDialog() {
  showExitDialog.value = false
}

function confirmExit() {
  showExitDialog.value = false
  if (leaving.value) return
  leaving.value = true

  const needsRecovery = Boolean(gameUrl.value && !errorMsg.value)
  wallet.setInGameSession(false)
  stopProgress()
  if (needsRecovery) {
    recoverSessionInBackground()
  }
  clearFrame()
  router.replace({ name: 'Home' })

  if (!needsRecovery) {
    wallet.fetchBalance(false).catch(() => {})
  }
}

function onFrameLoad() {
  finishProgress()
  setTimeout(() => {
    frameReady.value = true
    loading.value = false
  }, 350)
}

watch(gameUrl, (url) => {
  if (url) finishProgress()
})

onMounted(async () => {
  wallet.setInGameSession(true)
  sessionUniqueId.value = makeSessionId('ln')
  exitUniqueId.value = ''
  exitFired.value = false
  startProgress()
  const gameId = route.params.id
  gameIdRef.value = String(gameId)
  try {
    // 不要先拉全量 games/list（1200+ 条），跨境会卡死像“点了没反应”；名称/线路以 launch 返回为准
    gameName.value = String(gameId)
    const data = await gameStore.launchGame(gameId, sessionUniqueId.value)
    gameUrl.value = data.gameUrl
    if (data.name) gameName.value = data.name
    if (data.provider) gameProvider.value = data.provider
    if (data.apiCode) apiCodeRef.value = data.apiCode
    wallet.applyBalanceSnapshot({
      balance: data.balance,
      gameBalance: data.gameBalance || 0,
    })
    if (data.notice?.includes('留在游戏钱包') || data.notice?.includes('留在主钱包') || data.notice?.includes('退回主钱包')) {
      wallet.balanceNotice = data.notice
    } else {
      wallet.clearBalanceNotice()
    }
  } catch (e) {
    const raw = e.message || ''
    errorMsg.value = /timeout.*exceeded|ECONNABORTED/i.test(raw)
      ? t('games.launchTimeout')
      : (raw || t('games.launchFailed'))
    gameUrl.value = ''
    stopProgress()
    wallet.fetchBalance(true, { recoverPg: false, spin: false }).catch(() => {})
  } finally {
    if (!gameUrl.value) loading.value = false
  }
})

onBeforeUnmount(() => {
  stopProgress()
  // 必须在 clearFrame 之前判断，否则永远不触发回收
  const needsRecovery = Boolean(gameUrl.value && !errorMsg.value) && !exitFired.value
  clearFrame()
  if (needsRecovery) {
    recoverSessionInBackground()
  }
  wallet.setInGameSession(false)
})
</script>

<template>
  <div class="game-play">
    <button
      type="button"
      class="game-play__home"
      :disabled="leaving"
      :aria-label="t('nav.jogo')"
      @click="onHomeClick"
    >
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M4 11.5L12 5l8 6.5V19a1 1 0 0 1-1 1h-5v-6H10v6H5a1 1 0 0 1-1-1v-7.5z" fill="currentColor" />
      </svg>
    </button>

    <iframe
      v-if="gameUrl"
      :key="gameUrl"
      :src="gameUrl"
      class="game-play__frame"
      :class="{ 'game-play__frame--hidden': showSplash && !errorMsg }"
      allow="fullscreen; autoplay"
      sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-modals"
      referrerpolicy="no-referrer-when-downgrade"
      frameborder="0"
      @load="onFrameLoad"
    />

    <div v-if="showSplash" class="game-play__splash">
      <div v-if="!errorMsg" class="game-play__brand">
        <span class="game-play__brand-name">{{ providerBrand.name }}</span>
        <span class="game-play__brand-badge" :style="{ '--accent': providerBrand.accent }">
          <svg class="game-play__crown" width="14" height="10" viewBox="0 0 14 10" fill="none" aria-hidden="true">
            <path d="M1 8h12L11 2 8 5 5 1 2 5 1 8z" :fill="providerBrand.accent" />
          </svg>
          <span>{{ providerBrand.badge }}</span>
        </span>
      </div>

      <div v-if="errorMsg" class="game-play__error">
        <p>{{ errorMsg || t('games.launchFailed') }}</p>
      </div>

      <div v-else class="game-play__progress">
        <div class="game-play__progress-track">
          <span class="game-play__progress-dot" :style="{ left: `${progress}%` }" />
        </div>
      </div>
    </div>

    <div v-if="showExitDialog" class="game-play__dialog-mask" @click.self="closeExitDialog">
      <div class="game-play__dialog" role="dialog" aria-modal="true">
        <button type="button" class="game-play__dialog-close" :aria-label="t('common.close')" @click="closeExitDialog">
          ×
        </button>
        <h3 class="game-play__dialog-title">{{ t('games.exitTitle') }}</h3>
        <p class="game-play__dialog-msg">{{ t('games.exitConfirm') }}</p>
        <div class="game-play__dialog-actions">
          <button type="button" class="game-play__dialog-btn game-play__dialog-btn--ghost" @click="confirmExit">
            {{ t('games.exitGame') }}
          </button>
          <button type="button" class="game-play__dialog-btn game-play__dialog-btn--gold" @click="closeExitDialog">
            {{ t('games.reopenGame') }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped lang="scss">
.game-play {
  position: fixed;
  inset: 0;
  background: #000;
  z-index: 200;

  &__home {
    position: fixed;
    top: calc(12px + env(safe-area-inset-top, 0px));
    left: calc(12px + env(safe-area-inset-left, 0px));
    z-index: 220;
    width: 40px;
    height: 40px;
    border: none;
    border-radius: 10px;
    background: var(--accent-gradient-vertical);
    color: #fff;
    display: flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.35);

    &:disabled {
      opacity: 0.6;
      cursor: default;
    }
  }

  &__frame {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    border: none;
    background: #000;

    &--hidden {
      opacity: 0;
      pointer-events: none;
    }
  }

  &__splash {
    position: absolute;
    inset: 0;
    z-index: 210;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 28px;
    background: #000;
    padding: 24px;
  }

  &__brand {
    display: flex;
    align-items: center;
    gap: 10px;
    user-select: none;
  }

  &__brand-name {
    font-size: 28px;
    font-weight: 800;
    letter-spacing: 0.04em;
    color: #fff;
    line-height: 1;
  }

  &__brand-badge {
    position: relative;
    width: 52px;
    height: 52px;
    border-radius: 50%;
    border: 3px solid var(--accent, #f58220);
    display: flex;
    align-items: center;
    justify-content: center;
    color: #fff;
    font-size: 11px;
    font-weight: 800;
    letter-spacing: 0.02em;
    padding-top: 6px;
  }

  &__crown {
    position: absolute;
    top: -8px;
    left: 50%;
    transform: translateX(-50%);
  }

  &__progress {
    width: min(280px, 72vw);
  }

  &__progress-track {
    position: relative;
    height: 3px;
    border-radius: 2px;
    background: rgba(255, 255, 255, 0.12);
    overflow: visible;
  }

  &__progress-dot {
    position: absolute;
    top: 50%;
    width: 10px;
    height: 10px;
    margin-left: -5px;
    margin-top: -5px;
    border-radius: 50%;
    background: #f58220;
    box-shadow: 0 0 10px rgba(245, 130, 32, 0.8);
    transition: left 0.25s ease;
  }

  &__error {
    text-align: center;
    color: rgba(255, 255, 255, 0.75);
    font-size: 14px;
    line-height: 1.5;
    max-width: 280px;
  }

  &__dialog-mask {
    position: fixed;
    inset: 0;
    z-index: 300;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 24px;
    background: rgba(0, 0, 0, 0.55);
  }

  &__dialog {
    position: relative;
    width: min(320px, 100%);
    padding: 22px 20px 18px;
    border-radius: 16px;
    background: #2e2e33;
    box-shadow: 0 12px 40px rgba(0, 0, 0, 0.45);
  }

  &__dialog-close {
    position: absolute;
    top: 12px;
    right: 12px;
    width: 28px;
    height: 28px;
    border: none;
    background: transparent;
    color: rgba(255, 255, 255, 0.45);
    font-size: 22px;
    line-height: 1;
    cursor: pointer;
  }

  &__dialog-title {
    margin: 0 0 14px;
    text-align: center;
    font-size: 17px;
    font-weight: 700;
    color: #fff;
  }

  &__dialog-msg {
    margin: 0 0 22px;
    text-align: center;
    font-size: 14px;
    line-height: 1.5;
    color: rgba(255, 255, 255, 0.88);
  }

  &__dialog-actions {
    display: flex;
    gap: 10px;
  }

  &__dialog-btn {
    flex: 1;
    height: 40px;
    border: none;
    border-radius: 20px;
    font-size: 14px;
    font-weight: 600;
    cursor: pointer;

    &--ghost {
      background: linear-gradient(180deg, #4a5568, #3a4250);
      color: rgba(255, 255, 255, 0.75);
    }

    &--gold {
      background: var(--accent-gradient-vertical);
      color: #fff;
    }
  }
}
</style>
