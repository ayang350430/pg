<script setup>
import { ref, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { useGameStore } from '@/stores'
import PageNavbar from '@/components/PageNavbar.vue'

const { t } = useI18n()
const gameStore = useGameStore()
const expanded = ref(null)

onMounted(() => gameStore.fetchNotices())
</script>

<template>
  <div class="notice-page">
    <PageNavbar :title="t('notices.title')" />
    <div class="notice-page__list">
      <div v-for="n in gameStore.notices" :key="n.id" class="notice-page__item card">
        <button type="button" class="notice-page__head" @click="expanded = expanded === n.id ? null : n.id">
          <span>{{ n.title }}</span>
          <span class="text-muted">{{ n.createdAt }}</span>
        </button>
        <p v-if="expanded === n.id" class="notice-page__body">{{ n.content }}</p>
      </div>
    </div>
  </div>
</template>

<style scoped lang="scss">
.notice-page {
  min-height: 100%;
  background: #fff;
  &__list { padding: 16px; display: flex; flex-direction: column; gap: 10px; }
  &__head {
    display: flex;
    justify-content: space-between;
    width: 100%;
    text-align: left;
    font-weight: 600;
    font-size: 14px;
    span:last-child { font-size: 11px; font-weight: 400; }
  }
  &__body { margin-top: 10px; font-size: 13px; color: var(--text-secondary); line-height: 1.5; }
}
</style>
