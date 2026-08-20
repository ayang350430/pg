<script setup>
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useAuthStore, useWalletStore } from '@/stores'
import { requireAuth } from '@/composables/useAuthModal'
import { useDisplayCurrency } from '@/composables/useDisplayCurrency'

const router = useRouter()
const { t } = useI18n()
const auth = useAuthStore()
const wallet = useWalletStore()
const { unit, gameWalletDisplay } = useDisplayCurrency()

const maskedUsername = computed(() => {
  const name = String(auth.user?.username || '')
  if (name.length <= 3) return name || '—'
  return `${name.slice(0, 2)}***${name.slice(-2)}`
})

const honorLabel = computed(() => `${t('home.honorBadge')}${auth.user?.vipLevel ?? 0}`)

const displayBalance = computed(() => {
  if (!auth.isLoggedIn) return '0.00'
  return gameWalletDisplay.value.toFixed(2)
})

const quickActions = [
  { key: 'deposit', labelKey: 'home.quickDeposit', route: '/deposit', icon: 'deposit' },
  { key: 'withdraw', labelKey: 'home.quickWithdraw', route: '/account?tab=withdraw', icon: 'withdraw' },
  { key: 'transfer', labelKey: 'profile.fundRecords', route: '/account?tab=history', icon: 'transfer' },
  { key: 'vip', labelKey: 'nav.vip', route: '/vip', icon: 'vip' },
]

async function refreshBalance() {
  if (!auth.isLoggedIn || wallet.balanceRefreshing) return
  await wallet.fetchBalance(true, { recoverPg: true })
}

function goQuickAction(item) {
  requireAuth(auth.isLoggedIn, () => router.push(item.route))
}
</script>

<template>
  <section v-if="auth.isLoggedIn" class="home-user-panel">
    <div class="home-user-panel__top">
      <div class="home-user-panel__info">
        <span class="home-user-panel__avatar" aria-hidden="true">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
            <circle cx="12" cy="8" r="4" stroke="currentColor" stroke-width="1.8" />
            <path d="M5 20c0-3.3 3.1-6 7-6s7 2.7 7 6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
          </svg>
        </span>
        <span class="home-user-panel__name">{{ maskedUsername }}</span>
        <span class="home-user-panel__honor">{{ honorLabel }}</span>
      </div>

      <button
        type="button"
        class="home-user-panel__balance"
        :class="{ 'home-user-panel__balance--refreshing': wallet.balanceRefreshing }"
        :disabled="wallet.balanceRefreshing"
        :aria-busy="wallet.balanceRefreshing"
        @click="refreshBalance"
      >
        <span class="home-user-panel__balance-amount">
          {{ displayBalance }}
          <span class="home-user-panel__currency">{{ unit }}</span>
        </span>
        <span class="home-user-panel__refresh" aria-hidden="true">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" :class="{ 'is-spinning': wallet.balanceRefreshing }">
            <path d="M4 12a8 8 0 018-8v3M20 12a8 8 0 01-8 8v-3" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
            <path d="M20 5v3h-3M4 19v-3h3" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </span>
      </button>
    </div>

    <div class="home-user-panel__actions">
      <button
        v-for="action in quickActions"
        :key="action.key"
        type="button"
        class="home-user-panel__action"
        @click="goQuickAction(action)"
      >
        <span class="home-user-panel__action-icon" :class="`home-user-panel__action-icon--${action.icon}`" aria-hidden="true">
          <svg v-if="action.icon === 'deposit'" width="20" height="20" viewBox="0 0 24 24" fill="none">
            <rect x="3" y="6" width="18" height="13" rx="2" stroke="currentColor" stroke-width="1.6" />
            <path d="M3 10h18" stroke="currentColor" stroke-width="1.6" />
            <path d="M12 14v3M10.5 15.5h3" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
          </svg>
          <svg v-else-if="action.icon === 'withdraw'" width="20" height="20" viewBox="0 0 24 24" fill="none">
            <rect x="3" y="6" width="18" height="13" rx="2" stroke="currentColor" stroke-width="1.6" />
            <path d="M12 11v4M10.5 12.5h3" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
          </svg>
          <svg v-else-if="action.icon === 'transfer'" width="20" height="20" viewBox="0 0 24 24" fill="none">
            <path d="M7 7h11M14 4l4 3-4 3" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" />
            <path d="M17 17H6M10 20l-4-3 4-3" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
          <svg v-else width="20" height="20" viewBox="0 0 24 24" fill="none">
            <path d="M12 2l2.4 4.9 5.4.8-3.9 3.8.9 5.3L12 14.8 7.2 16.8l.9-5.3L4.2 7.7l5.4-.8L12 2z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" />
          </svg>
        </span>
        <span class="home-user-panel__action-label">{{ t(action.labelKey) }}</span>
      </button>
    </div>
  </section>
</template>

<style scoped lang="scss">
.home-user-panel {
  margin: 6px 8px 10px;
  padding: 14px 14px 12px;
  background:
    radial-gradient(100% 80% at 100% 0%, rgba(155, 127, 232, 0.12) 0%, transparent 55%),
    linear-gradient(180deg, var(--bg-card) 0%, color-mix(in srgb, var(--bg-card) 88%, var(--accent-soft-bg)) 100%);
  border-radius: 16px;
  box-shadow: var(--shadow);
  border: 1px solid var(--border);

  &__top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    margin-bottom: 14px;
    min-width: 0;
    padding-bottom: 12px;
    border-bottom: 1px solid var(--border);
  }

  &__info {
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
    flex: 1;
  }

  &__avatar {
    width: 30px;
    height: 30px;
    border-radius: 50%;
    background: color-mix(in srgb, var(--accent) 14%, var(--bg-elevated));
    color: var(--accent);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--accent) 18%, transparent);
  }

  &__name {
    font-size: 13px;
    font-weight: 600;
    color: var(--text-primary);
    white-space: nowrap;
  }

  &__honor {
    flex-shrink: 0;
    padding: 2px 8px;
    border-radius: 999px;
    background: linear-gradient(135deg, #8f75e8 0%, #6b8ef0 100%);
    color: #fff;
    font-size: 10px;
    font-weight: 700;
    line-height: 1.35;
    box-shadow: 0 2px 6px rgba(107, 142, 240, 0.28);
  }

  &__balance {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 0;
    border: none;
    background: transparent;
    cursor: pointer;
    flex-shrink: 0;

    &--refreshing {
      cursor: wait;
      opacity: 0.85;
    }

    &:disabled {
      cursor: wait;
    }
  }

  &__balance-amount {
    font-size: 22px;
    font-weight: 800;
    color: var(--text-primary);
    line-height: 1;
    letter-spacing: -0.02em;
  }

  &__currency {
    font-size: 16px;
    font-weight: 700;
    margin-right: 2px;
  }

  &__refresh {
    width: 26px;
    height: 26px;
    border-radius: 50%;
    background: linear-gradient(135deg, #5b8def, #7b61c7);
    color: #fff;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    box-shadow: 0 2px 6px rgba(91, 141, 239, 0.35);

    svg.is-spinning {
      animation: home-user-spin 0.8s linear infinite;
    }
  }

  &__actions {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 6px;
  }

  &__action {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 5px;
    padding: 0;
    border: none;
    background: transparent;
    cursor: pointer;
    color: var(--text-secondary);
  }

  &__action-icon {
    width: 44px;
    height: 44px;
    border-radius: 12px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    background: linear-gradient(145deg, #9b7fe8 0%, #7b61c7 45%, #6b8ef0 100%);
    color: #fff;
    box-shadow:
      0 4px 12px rgba(107, 142, 240, 0.26),
      inset 0 1px 0 rgba(255, 255, 255, 0.22);
    transition: transform 0.15s ease;
  }

  &__action:active &__action-icon {
    transform: scale(0.94);
  }

  &__action-label {
    font-size: 11px;
    font-weight: 600;
    color: var(--text-secondary);
    line-height: 1.2;
  }
}

@keyframes home-user-spin {
  to { transform: rotate(360deg); }
}
</style>
