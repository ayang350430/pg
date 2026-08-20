<script setup>
import { useI18n } from 'vue-i18n'
import {
  appAlertOpen,
  appAlertTitle,
  appAlertMessage,
  appAlertConfirmText,
  closeAppAlert,
} from '@/composables/useAppAlert'

const { t } = useI18n()
</script>

<template>
  <Teleport to="body">
    <div v-if="appAlertOpen" class="app-alert" role="presentation">
      <div class="app-alert__backdrop" @click="closeAppAlert" />
      <div class="app-alert__panel" role="alertdialog" aria-modal="true">
        <button type="button" class="app-alert__close" :aria-label="t('common.close')" @click="closeAppAlert">
          ×
        </button>
        <h3 v-if="appAlertTitle" class="app-alert__title">{{ appAlertTitle }}</h3>
        <p class="app-alert__message">{{ appAlertMessage }}</p>
        <button type="button" class="app-alert__confirm" @click="closeAppAlert">
          {{ appAlertConfirmText || t('common.confirm') }}
        </button>
      </div>
    </div>
  </Teleport>
</template>

<style scoped lang="scss">
.app-alert {
  position: fixed;
  inset: 0;
  z-index: 10001;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;

  &__backdrop {
    position: absolute;
    inset: 0;
    background: rgba(0, 0, 0, 0.55);
  }

  &__panel {
    position: relative;
    width: min(320px, 100%);
    padding: 22px 20px 18px;
    border-radius: 16px;
    background: #fff;
    box-shadow: 0 12px 40px rgba(0, 0, 0, 0.18);
  }

  &__close {
    position: absolute;
    top: 10px;
    right: 10px;
    width: 28px;
    height: 28px;
    border: none;
    background: transparent;
    color: #bbb;
    font-size: 22px;
    line-height: 1;
    cursor: pointer;
  }

  &__title {
    margin: 0 0 12px;
    text-align: center;
    font-size: 17px;
    font-weight: 700;
    color: #222;
  }

  &__message {
    margin: 0 0 20px;
    text-align: center;
    font-size: 14px;
    line-height: 1.55;
    color: #555;
    word-break: break-word;
  }

  &__confirm {
    display: block;
    width: 100%;
    height: 42px;
    border: none;
    border-radius: 21px;
    background: var(--accent-gradient-vertical);
    color: #fff;
    font-size: 15px;
    font-weight: 600;
    cursor: pointer;
    box-shadow: 0 4px 12px rgba(123, 97, 199, 0.28);
  }
}
</style>
