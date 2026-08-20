<script setup>
import { useI18n } from 'vue-i18n'
import { useAuthStore } from '@/stores'
import PageNavbar from '@/components/PageNavbar.vue'
import { openLanguagePicker } from '@/composables/useLocale'
import { useLocaleConfigStore } from '@/stores/localeConfig'

const { t, locale } = useI18n()
const auth = useAuthStore()
const localeConfig = useLocaleConfigStore()

function toggleLocale() {
  openLanguagePicker()
}

function currentLangLabel() {
  const lang = localeConfig.enabledLanguages.find((l) => l.id === locale.value)
  return lang ? t(lang.labelKey) : locale.value
}
</script>

<template>
  <div class="settings-page">
    <PageNavbar :title="t('profile.settings')" />
    <div class="settings-page__body">
      <section class="settings-page__card" aria-label="settings">
        <button type="button" class="settings-page__row" @click="toggleLocale">
          <span class="settings-page__left">
            <span class="settings-page__icon"><i class="iconfont icon-community" /></span>
            {{ t('profile.language') }}
          </span>
          <span class="settings-page__right">
            {{ currentLangLabel() }}
            <i class="iconfont icon-right" />
          </span>
        </button>
        <div class="settings-page__row settings-page__row--static">
          <span class="settings-page__left">
            <span class="settings-page__icon"><i class="iconfont icon-version" /></span>
            {{ t('settings.version') }}
          </span>
          <span class="settings-page__right settings-page__right--muted">1.1.0</span>
        </div>
        <div v-if="auth.user" class="settings-page__row settings-page__row--static">
          <span class="settings-page__left">
            <span class="settings-page__icon"><i class="iconfont icon-user" /></span>
            {{ t('settings.userId') }}
          </span>
          <span class="settings-page__right settings-page__right--muted">{{ auth.user.id }}</span>
        </div>
      </section>
    </div>
  </div>
</template>

<style scoped lang="scss">
.settings-page {
  min-height: 100%;
  background: var(--bg-secondary, #f7f7f7);
  padding-bottom: calc(var(--bottom-nav-h) + 20px);

  &__body {
    padding: 14px;
  }

  &__card {
    background: var(--bg-card, #fff);
    border-radius: 14px;
    overflow: hidden;
    box-shadow: 0 2px 12px rgba(0, 0, 0, 0.04);
  }

  &__row {
    width: 100%;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 15px 16px;
    text-align: left;
    font-size: 14px;
    color: var(--text-primary, #222);
    background: transparent;
    border: none;
    border-bottom: 1px solid var(--border, #f0f0f0);

    &:last-child {
      border-bottom: none;
    }

    &--static {
      cursor: default;
    }
  }

  &__left {
    display: flex;
    align-items: center;
    gap: 12px;
    min-width: 0;
    font-weight: 500;
  }

  &__icon {
    width: 34px;
    height: 34px;
    border-radius: 10px;
    background: var(--accent-soft-bg);
    border: 1px solid rgba(123, 97, 199, 0.25);
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--accent-gold);
    flex-shrink: 0;

    .iconfont {
      font-size: 16px;
      line-height: 1;
      color: inherit;
      margin: 0;
    }
  }

  &__right {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    flex-shrink: 0;
    font-size: 13px;
    color: var(--text-secondary, #666);

    .iconfont {
      font-size: 12px;
      color: var(--text-muted, #bbb);
    }

    &--muted {
      color: var(--text-muted, #999);
    }
  }
}

html[data-theme='dark'] .settings-page__icon {
  background: rgba(123, 97, 199, 0.12);
  border-color: rgba(123, 97, 199, 0.28);
}
</style>
