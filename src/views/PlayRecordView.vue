<script setup>
import { onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { useWalletStore } from '@/stores'
import { useDisplayCurrency } from '@/composables/useDisplayCurrency'
import PageNavbar from '@/components/PageNavbar.vue'
import EmptyState from '@/components/EmptyState.vue'

const { t } = useI18n()
const wallet = useWalletStore()
const { formatUsdt } = useDisplayCurrency()

onMounted(() => wallet.fetchBets())
</script>

<template>
  <div class="record-page">
    <PageNavbar :title="t('profile.playRecord')" />
    <div class="record-page__list">
      <div v-for="bet in wallet.bets" :key="bet.id" class="record-page__item card">
        <div class="record-page__game">{{ bet.gameName }}</div>
        <div class="record-page__meta text-muted">{{ bet.createdAt }}</div>
        <div class="record-page__amounts">
          <span>{{ t('record.bet') }}: {{ formatUsdt(bet.betAmount) }}</span>
          <span :class="Number(bet.netAmount || 0) >= 0 ? 'text-accent' : 'text-gold'">
            {{ Number(bet.netAmount || 0) >= 0 ? '+' : '' }}{{ formatUsdt(bet.netAmount) }}
          </span>
        </div>
      </div>
      <EmptyState v-if="!wallet.bets.length" :text="t('record.empty')" />
    </div>
  </div>
</template>

<style scoped lang="scss">
.record-page {
  min-height: 100%;
  background: #fff;
  &__list { padding: 16px; display: flex; flex-direction: column; gap: 10px; }
  &__item { padding: 14px; }
  &__game { font-weight: 600; margin-bottom: 4px; }
  &__meta { font-size: 12px; margin-bottom: 8px; }
  &__amounts { display: flex; justify-content: space-between; font-size: 13px; }
}
</style>
