<script setup>
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useAppTheme } from '@/composables/useAppTheme'
import { useRegisterSuccess, closeRegisterSuccess } from '@/composables/useRegisterSuccess'

const router = useRouter()
const { t } = useI18n()
const { open } = useRegisterSuccess()
const { appTheme, setAppTheme } = useAppTheme()

function goDeposit() {
  closeRegisterSuccess()
  router.push('/deposit')
}

function browseHome() {
  closeRegisterSuccess()
  router.push('/')
}
</script>

<template>
  <Teleport to="body">
    <div v-if="open" class="reg-success">
      <div class="reg-success__panel">
        <div class="reg-success__icon" aria-hidden="true">
          <svg viewBox="0 0 64 64" fill="none">
            <circle cx="32" cy="32" r="32" fill="#22c55e" />
            <path d="M18 32l10 10 18-20" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </div>

        <h2 class="reg-success__title">{{ t('auth.registerSuccessTitle') }}</h2>
        <p class="reg-success__subtitle">{{ t('auth.registerSuccessSubtitle') }}</p>

        <div class="reg-success__theme">
          <h3 class="reg-success__theme-title">{{ t('auth.chooseTheme') }}</h3>
          <div class="reg-success__theme-list">
            <button
              type="button"
              class="reg-success__theme-item"
              :class="{ 'reg-success__theme-item--active': appTheme === 'dark' }"
              @click="setAppTheme('dark')"
            >
              <span class="reg-success__theme-icon" aria-hidden="true">🌙</span>
              <span>{{ t('auth.themeDark') }}</span>
              <span class="reg-success__radio" :class="{ 'reg-success__radio--on': appTheme === 'dark' }" />
            </button>
            <button
              type="button"
              class="reg-success__theme-item"
              :class="{ 'reg-success__theme-item--active': appTheme === 'light' }"
              @click="setAppTheme('light')"
            >
              <span class="reg-success__theme-icon" aria-hidden="true">☀️</span>
              <span>{{ t('auth.themeLight') }}</span>
              <span class="reg-success__radio" :class="{ 'reg-success__radio--on': appTheme === 'light' }" />
            </button>
          </div>
        </div>

        <button type="button" class="reg-success__deposit" @click="goDeposit">
          {{ t('auth.goDeposit') }}
        </button>
        <button type="button" class="reg-success__skip" @click="browseHome">
          {{ t('auth.skipDepositBrowse') }}
        </button>
      </div>
    </div>
  </Teleport>
</template>

<style scoped lang="scss">
.reg-success {
  position: fixed;
  inset: 0;
  z-index: 12000;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px 20px;
  background: var(--bg-primary);
  color: var(--text-primary);

  &__panel {
    width: 100%;
    max-width: 420px;
    text-align: center;
  }

  &__icon {
    width: 72px;
    height: 72px;
    margin: 0 auto 20px;

    svg {
      width: 100%;
      height: 100%;
      display: block;
    }
  }

  &__title {
    font-size: 22px;
    font-weight: 700;
    color: var(--text-primary);
    margin-bottom: 8px;
  }

  &__subtitle {
    font-size: 14px;
    color: var(--text-muted);
    margin-bottom: 28px;
  }

  &__theme-title {
    font-size: 15px;
    font-weight: 600;
    color: var(--text-primary);
    margin-bottom: 14px;
    position: relative;
    display: inline-block;

    &::after {
      content: '';
      position: absolute;
      left: 50%;
      bottom: -4px;
      transform: translateX(-50%);
      width: 28px;
      height: 3px;
      border-radius: 2px;
      background: linear-gradient(90deg, var(--accent-hover), #cbb8ff);
    }
  }

  &__theme {
    margin-bottom: 28px;
  }

  &__theme-list {
    display: flex;
    flex-direction: column;
    gap: 12px;
    margin-top: 18px;
  }

  &__theme-item {
    display: flex;
    align-items: center;
    gap: 10px;
    width: 100%;
    padding: 14px 16px;
    border: 1.5px solid var(--border);
    border-radius: 999px;
    background: var(--bg-card);
    font-size: 15px;
    color: var(--text-primary);
    transition: border-color 0.2s, box-shadow 0.2s;

    &--active {
      border-color: var(--accent-hover);
      box-shadow: 0 0 0 1px rgba(212, 168, 75, 0.25);
    }
  }

  &__theme-icon {
    font-size: 18px;
    line-height: 1;
  }

  &__radio {
    margin-left: auto;
    width: 18px;
    height: 18px;
    border: 2px solid #ccc;
    border-radius: 50%;
    flex-shrink: 0;

    &--on {
      border-color: #22c55e;
      background: radial-gradient(circle at center, #22c55e 45%, transparent 46%);
    }
  }

  &__deposit {
    width: 100%;
    padding: 14px 20px;
    border-radius: 12px;
    background: var(--accent-gradient-vertical-deep);
    color: #fff;
    font-size: 17px;
    font-weight: 600;
    box-shadow: 0 4px 14px rgba(212, 168, 75, 0.35);
    margin-bottom: 16px;
  }

  &__skip {
    font-size: 14px;
    color: var(--text-muted);
    padding: 4px 8px;
  }
}
</style>
