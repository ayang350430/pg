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

onMounted(() => wallet.fetchRebates())
</script>

<template>
  <div class="rebate-page">
    <PageNavbar :title="t('profile.rebate')" />
    <div class="rebate-page__list">
      <div v-for="item in wallet.rebates" :key="item.id" class="rebate-page__item card">
        <div>
          <span class="rebate-page__amount text-gold">+{{ formatUsdt(item.money) }}</span>
          <p class="text-muted">{{ item.memo }}</p>
        </div>
        <span class="text-muted">{{ item.createdAt }}</span>
      </div>
      <EmptyState v-if="!wallet.rebates.length" :text="t('record.empty')" />
    </div>
  </div>
</template>

<style scoped lang="scss">
.rebate-page {
  min-height: 100%;
  background: #fff;
  &__list { padding: 16px; display: flex; flex-direction: column; gap: 10px; }
  &__item { display: flex; justify-content: space-between; align-items: center; padding: 14px; }
  &__amount { font-size: 18px; font-weight: 700; display: block; margin-bottom: 4px; }
}
</style>
