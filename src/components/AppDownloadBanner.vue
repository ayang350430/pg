<script setup>
import { ref, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { handleAppDownload } from '@/composables/useAppDownload'
import { isStandaloneApp } from '@/utils/platform'
import BrandLogo from '@/components/BrandLogo.vue'

const { t } = useI18n()
const visible = ref(false)

const STORAGE_KEY = 'pg_app_banner_dismissed'

onMounted(() => {
  if (isStandaloneApp()) {
    visible.value = false
    return
  }
  visible.value = localStorage.getItem(STORAGE_KEY) !== '1'
})

function dismiss() {
  visible.value = false
  localStorage.setItem(STORAGE_KEY, '1')
}

function onDownload() {
  handleAppDownload(t)
}
</script>

<template>
  <div v-if="visible" class="app-banner">
    <button type="button" class="app-banner__close" :aria-label="t('common.close')" @click="dismiss">×</button>
    <BrandLogo variant="icon" :height="32" class="app-banner__icon" />
    <div class="app-banner__text">
      <strong>{{ t('home.appBanner.title') }}</strong>
      <span>{{ t('home.appBanner.subtitle') }}</span>
    </div>
    <button type="button" class="app-banner__cta" @click="onDownload">
      {{ t('home.appBanner.download') }}
    </button>
  </div>
</template>

<style scoped lang="scss">
.app-banner {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 4px 8px;
  background: var(--bg-card);
  border-bottom: 1px solid var(--border);
  width: 100%;
  box-sizing: border-box;

  &__close {
    flex-shrink: 0;
    width: 22px;
    height: 22px;
    border: none;
    background: transparent;
    color: var(--text-muted);
    font-size: 18px;
    line-height: 1;
    padding: 0;
    cursor: pointer;
  }

  &__icon {
    width: 36px;
    height: 36px;
    border-radius: 8px;
    object-fit: contain;
    flex-shrink: 0;
    background: var(--bg-card);
    border: 1px solid var(--border);
    padding: 2px;
  }

  &__text {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 1px;

    strong {
      font-size: 13px;
      font-weight: 700;
      color: var(--text-primary);
      line-height: 1.2;
    }

    span {
      font-size: 11px;
      color: var(--text-muted);
      line-height: 1.2;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
  }

  &__cta {
    flex-shrink: 0;
    padding: 5px 12px;
    border: none;
    border-radius: 14px;
    background: var(--brand-gradient);
    color: #fff;
    font-size: 11px;
    font-weight: 600;
    cursor: pointer;
    box-shadow: 0 2px 6px rgba(123, 97, 199, 0.25);
  }
}
</style>
