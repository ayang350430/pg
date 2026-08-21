<script setup>
import { RouterLink } from 'vue-router'
import { useI18n } from 'vue-i18n'
import BrandLogo from '@/components/BrandLogo.vue'
import { useDisplayCurrency } from '@/composables/useDisplayCurrency'

defineProps({
  balance: { type: Number, default: 0 },
  user: { type: Object, default: null },
})

const { t, locale } = useI18n()
const { unit, usdtToDisplay } = useDisplayCurrency()

function toggleLocale() {
  locale.value = locale.value === 'pt-BR' ? 'zh-CN' : 'pt-BR'
}
</script>

<template>
  <header class="app-header">
    <RouterLink to="/" class="app-header__brand">
      <BrandLogo variant="wordmark" :height="40" />
    </RouterLink>

    <div class="app-header__actions">
      <button class="app-header__lang" type="button" @click="toggleLocale">
        {{ locale === 'pt-BR' ? '中文' : 'PT' }}
      </button>
      <div v-if="user" class="app-header__balance">
        <span class="app-header__balance-label">{{ unit }}</span>
        <span class="app-header__balance-value">{{ usdtToDisplay(balance).toFixed(2) }}</span>
      </div>
      <RouterLink to="/deposit" class="btn btn--gold btn--sm">{{ t('wallet.deposit') }}</RouterLink>
    </div>
  </header>
</template>

<style scoped lang="scss">
.app-header {
  height: var(--header-h);
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 16px;
  background: var(--bg-secondary);
  border-bottom: 1px solid var(--border);
  position: sticky;
  top: 0;
  z-index: 100;

  &__brand {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  &__logo {
    width: 32px;
    height: 32px;
    background: var(--brand-gradient);
    border-radius: 8px;
    display: flex;
    align-items: center;
    justify-content: center;
    font-weight: 800;
    font-size: 13px;
    color: #000;
  }

  &__name {
    font-weight: 700;
    font-size: 16px;
  }

  &__actions {
    display: flex;
    align-items: center;
    gap: 10px;
  }

  &__lang {
    font-size: 12px;
    color: var(--text-secondary);
    padding: 4px 8px;
    border: 1px solid var(--border);
    border-radius: 6px;

    &:hover {
      color: var(--accent);
      border-color: var(--accent);
    }
  }

  &__balance {
    display: none;
    align-items: baseline;
    gap: 2px;
    background: var(--bg-elevated);
    padding: 4px 10px;
    border-radius: 6px;
    border: 1px solid var(--border);
  }

  &__balance-label {
    font-size: 11px;
    color: var(--accent);
    font-weight: 600;
  }

  &__balance-value {
    font-size: 14px;
    font-weight: 700;
    color: var(--accent-gold);
  }
}

@media (min-width: 480px) {
  .app-header__balance {
    display: flex;
  }
}
</style>
