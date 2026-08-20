<script setup>
import { ref, computed, onMounted, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import api from '@/api'
import PageNavbar from '@/components/PageNavbar.vue'
import { pickI18nText } from '@/composables/useActivityI18n'

const route = useRoute()
const { locale } = useI18n()
const content = ref(null)

const pageContent = computed(() => {
  if (!content.value) return ''
  return pickI18nText(content.value.contentI18n, locale.value, content.value.content || '')
})

async function load() {
  const res = await api.getCms(route.params.type)
  content.value = res.data
}

onMounted(load)
watch(() => route.params.type, load)
</script>

<template>
  <div class="cms-page">
    <PageNavbar :title="content?.title || '...'" />
    <div v-if="content" class="cms-page__body card">
      <div v-html="pageContent" />
    </div>
  </div>
</template>

<style scoped lang="scss">
.cms-page {
  min-height: 100%;
  background: #fff;
  &__body {
    margin: 16px;
    font-size: 14px;
    line-height: 1.6;
    color: var(--text-secondary);
  }
}
</style>
