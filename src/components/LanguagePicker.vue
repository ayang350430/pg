<script setup>
import { ref, computed, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useLocaleConfigStore } from '@/stores/localeConfig'
import {
  languagePickerOpen,
  closeLanguagePicker,
  setLocale,
} from '@/composables/useLocale'

const { t, locale } = useI18n()
const localeConfig = useLocaleConfigStore()
const message = ref('')

const availableLanguages = computed(() => localeConfig.enabledLanguages)

watch(languagePickerOpen, (open) => {
  if (open) localeConfig.fetchConfig({ apply: false })
})

function pick(code) {
  if (!localeConfig.isLocaleEnabled(code)) return
  setLocale(code)
  closeLanguagePicker()
  message.value = t('language.changed')
  setTimeout(() => { message.value = '' }, 2000)
}
</script>

<template>
  <Teleport to="body">
    <div v-if="languagePickerOpen" class="lang-picker">
      <div class="lang-picker__backdrop" @click="closeLanguagePicker" />
      <div class="lang-picker__panel card">
        <button type="button" class="lang-picker__close" @click="closeLanguagePicker">×</button>
        <h3 class="lang-picker__title">{{ t('language.title') }}</h3>
        <button
          v-for="lang in availableLanguages"
          :key="lang.id"
          type="button"
          class="lang-picker__option"
          :class="{ 'lang-picker__option--active': locale === lang.id }"
          @click="pick(lang.id)"
        >
          <span>{{ t(lang.labelKey) }}</span>
          <span v-if="locale === lang.id" class="lang-picker__check">✓</span>
        </button>
      </div>
    </div>
    <p v-if="message" class="toast">{{ message }}</p>
  </Teleport>
</template>

<style scoped lang="scss">
.lang-picker {
  position: fixed;
  inset: 0;
  z-index: 10001;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;

  &__backdrop {
    position: absolute;
    inset: 0;
    background: rgba(0, 0, 0, 0.6);
  }

  &__panel {
    position: relative;
    width: 100%;
    max-width: 320px;
    padding: 24px;
  }

  &__close {
    position: absolute;
    top: 8px;
    right: 12px;
    font-size: 24px;
    color: var(--text-muted);
  }

  &__title {
    font-size: 18px;
    font-weight: 700;
    margin-bottom: 16px;
    text-align: center;
  }

  &__option {
    display: flex;
    align-items: center;
    justify-content: space-between;
    width: 100%;
    padding: 14px 16px;
    margin-bottom: 8px;
    border-radius: var(--radius-sm);
    border: 1px solid var(--border);
    font-size: 15px;
    color: var(--text-primary);
    transition: all 0.2s;

    &--active {
      border-color: var(--accent-light, #9b7fe8);
      background: rgba(245, 197, 24, 0.12);
      color: var(--accent-light, #9b7fe8);
      font-weight: 600;
    }
  }

  &__check {
    font-size: 16px;
  }
}
</style>
