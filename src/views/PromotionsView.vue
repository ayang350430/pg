<script setup>
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useGameStore } from '@/stores'
import api from '@/api'

const { t } = useI18n()
const gameStore = useGameStore()
const claiming = ref(null)
const message = ref('')

onMounted(() => gameStore.fetchPromotions())

async function handleClaim(id) {
  claiming.value = id
  message.value = ''
  try {
    await api.claimPromotion(id)
    await gameStore.fetchPromotions()
    message.value = t('promotions.claim') + ' ✓'
  } finally {
    claiming.value = null
  }
}
</script>

<template>
  <div class="promo-page">
    <h1 class="page-title">{{ t('promotions.title') }}</h1>

    <div class="promo-page__list">
      <div v-for="promo in gameStore.promotions" :key="promo.id" class="promo-page__item card">
        <div class="promo-page__head">
          <span v-if="promo.badge" class="promo-page__badge">{{ promo.badge }}</span>
          <h3 class="promo-page__title">{{ promo.title }}</h3>
        </div>
        <p class="promo-page__desc text-muted">{{ promo.desc }}</p>
        <div class="promo-page__footer">
          <span class="promo-page__expires">{{ t('promotions.expires') }}: {{ promo.expires }}</span>
          <button
            v-if="!promo.claimed"
            class="btn btn--primary btn--sm"
            type="button"
            :disabled="claiming === promo.id"
            @click="handleClaim(promo.id)"
          >
            {{ t('promotions.claim') }}
          </button>
          <span v-else class="promo-page__claimed">{{ t('promotions.claimed') }} ✓</span>
        </div>
      </div>
    </div>

    <p v-if="message" class="toast">{{ message }}</p>
  </div>
</template>

<style scoped lang="scss">
.promo-page {
  &__list {
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  &__item {
    border-left: 3px solid var(--accent);
  }

  &__head {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-bottom: 8px;
  }

  &__badge {
    background: var(--danger);
    color: #fff;
    font-size: 10px;
    font-weight: 700;
    padding: 2px 8px;
    border-radius: 4px;
  }

  &__title {
    font-size: 16px;
    font-weight: 600;
  }

  &__desc {
    font-size: 14px;
    margin-bottom: 12px;
  }

  &__footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }

  &__expires {
    font-size: 12px;
    color: var(--text-muted);
  }

  &__claimed {
    color: var(--accent);
    font-size: 13px;
    font-weight: 600;
  }
}
</style>
