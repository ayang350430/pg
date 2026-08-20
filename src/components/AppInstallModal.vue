<script setup>
import { useI18n } from 'vue-i18n'
import {
  appInstallModalOpen,
  appInstallModalMode,
  closeAppInstallModal,
  downloadAndroidFromModal,
} from '@/composables/useAppDownload'

const { t } = useI18n()
</script>

<template>
  <Teleport to="body">
    <div v-if="appInstallModalOpen" class="app-install" @click.self="closeAppInstallModal">
      <div class="app-install__panel">
        <button type="button" class="app-install__close" :aria-label="t('common.close')" @click="closeAppInstallModal">×</button>

        <img src="/apple-touch-icon.png" alt="" class="app-install__icon" />

        <h2 class="app-install__title">
          {{ appInstallModalMode === 'ios'
            ? t('home.appBanner.installTitleIos')
            : appInstallModalMode === 'android'
              ? t('home.appBanner.installTitleAndroid')
              : t('home.appBanner.installTitleDesktop') }}
        </h2>

        <template v-if="appInstallModalMode === 'ios'">
          <ol class="app-install__steps">
            <li>{{ t('home.appBanner.iosStep1') }}</li>
            <li>{{ t('home.appBanner.iosStep2') }}</li>
            <li>{{ t('home.appBanner.iosStep3') }}</li>
          </ol>
          <p class="app-install__note">{{ t('home.appBanner.iosNote') }}</p>
        </template>

        <template v-else-if="appInstallModalMode === 'android'">
          <p class="app-install__note">{{ t('home.appBanner.androidFallback') }}</p>
          <button type="button" class="app-install__btn app-install__btn--primary" @click="downloadAndroidFromModal">
            {{ t('home.appBanner.download') }}
          </button>
          <ol class="app-install__steps">
            <li>{{ t('home.appBanner.androidStep1') }}</li>
            <li>{{ t('home.appBanner.androidStep2') }}</li>
          </ol>
        </template>

        <template v-else>
          <p class="app-install__note">{{ t('home.appBanner.desktopHint') }}</p>
        </template>

        <button type="button" class="app-install__btn" @click="closeAppInstallModal">
          {{ t('common.confirm') }}
        </button>
      </div>
    </div>
  </Teleport>
</template>

<style scoped lang="scss">
.app-install {
  position: fixed;
  inset: 0;
  z-index: 12000;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
  background: rgba(0, 0, 0, 0.55);

  &__panel {
    position: relative;
    width: min(100%, 360px);
    padding: 24px 20px 20px;
    border-radius: 16px;
    background: var(--bg-card);
    box-shadow: 0 12px 40px rgba(0, 0, 0, 0.25);
  }

  &__close {
    position: absolute;
    top: 10px;
    right: 12px;
    border: none;
    background: transparent;
    color: var(--text-muted);
    font-size: 22px;
    line-height: 1;
    cursor: pointer;
  }

  &__icon {
    display: block;
    width: 64px;
    height: 64px;
    margin: 0 auto 12px;
    border-radius: 14px;
  }

  &__title {
    margin: 0 0 12px;
    font-size: 18px;
    font-weight: 700;
    text-align: center;
    color: var(--text-primary);
  }

  &__steps {
    margin: 0 0 12px;
    padding-left: 20px;
    color: var(--text-primary);
    font-size: 14px;
    line-height: 1.6;

    li + li {
      margin-top: 8px;
    }
  }

  &__note {
    margin: 0 0 16px;
    font-size: 13px;
    line-height: 1.5;
    color: var(--text-muted);
    text-align: center;
  }

  &__btn {
    width: 100%;
    padding: 12px;
    border: none;
    border-radius: 12px;
    background: var(--bg-secondary, #f5f5f5);
    color: var(--text-primary);
    font-size: 15px;
    font-weight: 600;
    cursor: pointer;

    &--primary {
      margin-bottom: 12px;
      background: var(--brand-gradient);
      color: #fff;
    }
  }
}
</style>
