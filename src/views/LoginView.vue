<script setup>
import { ref, onMounted } from 'vue'
import { useRouter, useRoute, RouterLink } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useAuthStore } from '@/stores'
import { useSupportStore } from '@/stores/supportConfig'
import { openCustomerSupport } from '@/composables/useSupport'
import { authNotice } from '@/composables/useAuthNotice'
import { isBannedMessage, normalizeBannedMessage } from '@/utils/sessionGuard'
import { loginBrandAssets } from '@/data/loginAssets'
import BrandLogo from '@/components/BrandLogo.vue'
import AuthLoginButton from '@/components/AuthLoginButton.vue'
import SliderCaptcha from '@/components/SliderCaptcha.vue'

const REMEMBER_KEY = 'pg_auth_remember'

const router = useRouter()
const route = useRoute()
const { t } = useI18n()
const auth = useAuthStore()
const support = useSupportStore()

const username = ref('')
const password = ref('')
const remember = ref(false)
const showPassword = ref(false)
const loading = ref(false)
const showCaptcha = ref(false)
const error = ref('')

function loadRemembered() {
  try {
    const raw = localStorage.getItem(REMEMBER_KEY)
    if (!raw) return
    const data = JSON.parse(raw)
    if (data?.username) username.value = data.username
    if (data?.password) password.value = data.password
    remember.value = true
  } catch {
    /* ignore */
  }
}

function applyErrorMessage(message = '') {
  error.value = isBannedMessage(message) ? normalizeBannedMessage(message) : message
}

function browseFirst() {
  router.push('/')
}

function openSupport() {
  openCustomerSupport(router)
}

function onForgotPassword() {
  openCustomerSupport(router)
}

async function doLogin() {
  error.value = ''
  loading.value = true
  try {
    await auth.login(username.value, password.value)
    if (remember.value) {
      localStorage.setItem(REMEMBER_KEY, JSON.stringify({ username: username.value, password: password.value }))
    } else {
      localStorage.removeItem(REMEMBER_KEY)
    }
    const redirect = route.query.redirect || '/'
    router.push(redirect)
  } catch (e) {
    applyErrorMessage(e.message)
  } finally {
    loading.value = false
  }
}

function handleLogin() {
  error.value = ''
  showCaptcha.value = true
}

function onCaptchaSuccess() {
  showCaptcha.value = false
  doLogin()
}

onMounted(() => {
  loadRemembered()
  if (authNotice.value) applyErrorMessage(authNotice.value)
})
</script>

<template>
  <div class="auth-page--6c">
    <div class="auth-panel">
      <div class="auth-panel__brands">
        <div class="auth-panel__brand">
          <BrandLogo variant="wordmark" :height="40" />
        </div>
        <div v-if="loginBrandAssets.partnerLogo" class="auth-panel__brand-divider" />
        <div v-if="loginBrandAssets.partnerLogo" class="auth-panel__brand">
          <img :src="loginBrandAssets.partnerLogo" alt="partner" />
        </div>
      </div>

      <h2 class="auth-panel__title">{{ t('auth.accountLogin') }}</h2>

      <form class="auth-panel__form" @submit.prevent="handleLogin">
        <div class="auth-panel__field">
          <i class="iconfont icon-user" />
          <input
            v-model="username"
            type="text"
            autocomplete="username"
            :placeholder="t('auth.usernamePlaceholder')"
            required
          />
        </div>
        <div class="auth-panel__field">
          <i class="iconfont icon-password" />
          <input
            v-model="password"
            :type="showPassword ? 'text' : 'password'"
            autocomplete="current-password"
            :placeholder="t('auth.passwordPlaceholder')"
            required
          />
          <button type="button" class="auth-panel__eye" @click="showPassword = !showPassword">
            <svg v-if="showPassword" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z" />
              <circle cx="12" cy="12" r="3" />
            </svg>
            <svg v-else viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
              <line x1="1" y1="1" x2="23" y2="23" />
            </svg>
          </button>
        </div>

        <div class="auth-panel__row">
          <label class="auth-panel__remember">
            <input v-model="remember" type="checkbox" />
            {{ t('auth.rememberPassword') }}
          </label>
          <button type="button" class="auth-panel__link" @click="onForgotPassword">
            {{ t('auth.forgotPassword') }}
          </button>
        </div>

        <p v-if="error" class="auth-error" :class="{ 'auth-error--ban': isBannedMessage(error) }">{{ error }}</p>

        <AuthLoginButton :loading="loading" :label="loading ? t('common.loading') : t('auth.login')" />

        <div class="auth-panel__register-pill">
          {{ t('auth.noAccountRegister') }}
          <RouterLink to="/register" class="auth-panel__register-link">{{ t('auth.clickRegister') }}</RouterLink>
        </div>
      </form>

      <div class="auth-panel__footer">
        <button type="button" class="auth-panel__footer-btn" @click="browseFirst">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <circle cx="12" cy="12" r="9" />
            <path d="M2 12h20" />
          </svg>
          {{ t('auth.browseFirst') }}
        </button>
        <button type="button" class="auth-panel__footer-btn" @click="openSupport">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M3 11h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H3v-7z" />
            <path d="M21 11h-3a2 2 0 0 0-2 2v3a2 2 0 0 0 2 2h3v-7z" />
          </svg>
          {{ t('auth.onlineSupport') }}
        </button>
      </div>
    </div>

    <button type="button" class="auth-shell__close" aria-label="close" @click="browseFirst">×</button>

    <SliderCaptcha
      :open="showCaptcha"
      @close="showCaptcha = false"
      @success="onCaptchaSuccess"
    />
  </div>
</template>

<style scoped lang="scss">
@import '@/styles/auth-panel.scss';

.auth-panel__register-link {
  text-decoration: none;
}
</style>
