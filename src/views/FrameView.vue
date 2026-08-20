<script setup>
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import PageNavbar from '@/components/PageNavbar.vue'

const route = useRoute()
const frameUrl = computed(() => route.query.url || '')
</script>

<template>
  <div class="frame-page">
    <PageNavbar title="Payment" />
    <iframe v-if="frameUrl" :src="frameUrl" class="frame-page__iframe" allow="payment" />
    <p v-else class="frame-page__empty">No URL</p>
  </div>
</template>

<style scoped lang="scss">
.frame-page {
  height: 100vh;
  display: flex;
  flex-direction: column;
  &__iframe { flex: 1; width: 100%; border: none; background: #fff; }
  &__empty { padding: 24px; text-align: center; color: var(--text-muted); }
}
</style>
