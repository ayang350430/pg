<script setup>
import { ref, computed, onMounted, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import api from '@/api'
import PageNavbar from '@/components/PageNavbar.vue'
import { activityFieldStrict } from '@/composables/useActivityI18n'
import { bannerImageUrl } from '@/utils/media'

const route = useRoute()
const { t, locale } = useI18n()
const activity = ref(null)

const pageTitle = computed(() =>
  activity.value ? activityFieldStrict(activity.value, 'title', locale.value) : t('events.title'),
)

const pageContent = computed(() =>
  activity.value ? activityFieldStrict(activity.value, 'content', locale.value) : '',
)

async function loadActivity() {
  const res = await api.getActivity(route.params.id)
  activity.value = res.data
}

onMounted(loadActivity)
watch(() => route.params.id, loadActivity)
</script>

<template>
  <div class="event-detail">
    <PageNavbar :title="pageTitle" />
    <div v-if="activity" class="event-detail__body">
      <img v-if="activity.image" :src="bannerImageUrl(activity.image)" :alt="pageTitle" class="event-detail__banner" />
      <div class="event-detail__content card" v-html="pageContent" />
    </div>
  </div>
</template>

<style scoped lang="scss">
.event-detail {
  min-height: 100%;
  background: #fff;
  &__body { padding: 0 0 16px; }
  &__banner {
    width: 100%;
    height: auto;
    display: block;
  }
  &__content { margin: 16px; font-size: 14px; line-height: 1.6; color: var(--text-secondary); }
}
</style>
