<script setup>
import { ref, watch, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useAuthStore } from '@/stores'
import { useSupportStore } from '@/stores/supportConfig'
import { openCustomerSupport } from '@/composables/useSupport'
import { loginModalOpen, loginModalTab, loginModalHint, loginModalInviteCode, closeLogin } from '@/composables/useAuthModal'
import { showRegisterSuccess } from '@/composables/useRegisterSuccess'
import { authNotice } from '@/composables/useAuthNotice'
import { isBannedMessage, normalizeBannedMessage } from '@/utils/sessionGuard'
import { loginBrandAssets } from '@/data/loginAssets'
import BrandLogo from '@/components/BrandLogo.vue'
import AuthLoginButton from '@/components/AuthLoginButton.vue'
import SliderCaptcha from '@/components/SliderCaptcha.vue'

const REMEMBER_KEY = 'pg_auth_remember'

const { t } = useI18n()
const auth = useAuthStore()
const support = useSupportStore()
const route = useRoute()
const router = useRouter()

const mode = ref('login')
const username = ref('')
const password = ref('')
const phone = ref('')
const firstName = ref('')
const lastName = ref('')
const inviteCode = ref('')
const remember = ref(false)
const showPassword = ref(false)
const error = ref('')
const loading = ref(false)
const showCaptcha = ref(false)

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

function persistRemember() {
  if (remember.value) {
    localStorage.setItem(REMEMBER_KEY, JSON.stringify({
      username: username.value,
      password: password.value,
    }))
  } else {
    localStorage.removeItem(REMEMBER_KEY)
  }
}

function resetForm(tab) {
  mode.value = tab
  error.value = ''
  showPassword.value = false
  inviteCode.value = loginModalInviteCode.value || route.query.code || ''
  if (!username.value && !password.value) loadRemembered()
}

watch(loginModalTab, (v) => { if (loginModalOpen.value) mode.value = v })
watch(loginModalOpen, (open) => {
  if (open) {
    mode.value = loginModalTab.value
    const hint = loginModalHint.value || authNotice.value
    error.value = isBannedMessage(hint) ? normalizeBannedMessage(hint) : hint
    resetForm(mode.value)
  }
}, { immediate: true })

onMounted(loadRemembered)

function switchMode(tab) {
  mode.value = tab
  error.value = ''
}

function browseFirst() {
  closeLogin()
}

function openSupport() {
  openCustomerSupport(router)
}

function onForgotPassword() {
  openCustomerSupport(router)
}

async function doLogin() {
  loading.value = true
  error.value = ''
  try {
    await auth.login(username.value, password.value)
    persistRemember()
    closeLogin()
  } catch (e) {
    error.value = isBannedMessage(e.message) ? normalizeBannedMessage(e.message) : e.message
  } finally {
    loading.value = false
  }
}

function submitLogin() {
  error.value = ''
  showCaptcha.value = true
}

function onCaptchaSuccess() {
  showCaptcha.value = false
  doLogin()
}

async function submitRegister() {
  error.value = ''
  if (!String(firstName.value || '').trim() || !String(lastName.value || '').trim()) {
    error.value = t('auth.nameRequired')
    return
  }
  const phoneDigits = String(phone.value || '').replace(/\D/g, '')
  if (phoneDigits.length < 8) {
    error.value = t('auth.phoneRequired')
    return
  }
  loading.value = true
  try {
    await auth.register({
      username: username.value,
      password: password.value,
      phone: phone.value,
      firstName: firstName.value.trim(),
      lastName: lastName.value.trim(),
      invitationCode: inviteCode.value,
    })
    closeLogin()
    showRegisterSuccess()
  } catch (e) {
    error.value = e.message
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <Teleport to="body">
    <div v-if="loginModalOpen" class="auth-shell">
      <div class="auth-shell__backdrop" @click="closeLogin" />
      <div class="auth-panel" role="dialog" aria-modal="true">
        <div class="auth-panel__brands">
          <div class="auth-panel__brand">
            <BrandLogo variant="wordmark" :height="40" />
          </div>
          <div v-if="loginBrandAssets.partnerLogo" class="auth-panel__brand-divider" />
          <div v-if="loginBrandAssets.partnerLogo" class="auth-panel__brand">
            <img :src="loginBrandAssets.partnerLogo" alt="partner" />
          </div>
        </div>

        <h2 class="auth-panel__title">
          {{ mode === 'login' ? t('auth.accountLogin') : t('auth.accountRegister') }}
        </h2>

        <form v-if="mode === 'login'" class="auth-panel__form" @submit.prevent="submitLogin">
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
            <button type="button" class="auth-panel__eye" :aria-label="t('auth.togglePassword')" @click="showPassword = !showPassword">
              <svg v-if="showPassword" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z" />
                <circle cx="12" cy="12" r="3" />
              </svg>
              <svg v-else viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
                <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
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
            <button type="button" class="auth-panel__register-link" @click="switchMode('register')">
              {{ t('auth.clickRegister') }}
            </button>
          </div>
        </form>

        <form v-else class="auth-panel__form" @submit.prevent="submitRegister">
          <div class="auth-panel__field">
            <i class="iconfont icon-user" />
            <input v-model="username" type="text" :placeholder="t('auth.usernamePlaceholder')" required />
          </div>
          <div class="auth-panel__field">
            <i class="iconfont icon-user" />
            <input v-model="firstName" type="text" :placeholder="t('auth.firstName')" required autocomplete="given-name" />
          </div>
          <div class="auth-panel__field">
            <i class="iconfont icon-user" />
            <input v-model="lastName" type="text" :placeholder="t('auth.lastName')" required autocomplete="family-name" />
          </div>
          <div class="auth-panel__field">
            <i class="iconfont icon-service" />
            <input v-model="phone" type="tel" :placeholder="t('auth.phonePlaceholder')" required autocomplete="tel" />
          </div>
          <div class="auth-panel__field">
            <i class="iconfont icon-password" />
            <input
              v-model="password"
              :type="showPassword ? 'text' : 'password'"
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
          <div class="auth-panel__field">
            <i class="iconfont icon-code" />
            <input v-model="inviteCode" type="text" :placeholder="t('invite.codeOptional')" />
          </div>

          <p v-if="error" class="auth-error">{{ error }}</p>

          <AuthLoginButton :loading="loading" :label="loading ? t('common.loading') : t('auth.register')" />

          <div class="auth-panel__register-pill">
            {{ t('auth.hasAccountLogin') }}
            <button type="button" class="auth-panel__register-link" @click="switchMode('login')">
              {{ t('auth.clickLogin') }}
            </button>
          </div>
        </form>

        <div class="auth-panel__footer">
          <button type="button" class="auth-panel__footer-btn" @click="browseFirst">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <circle cx="12" cy="12" r="9" />
              <path d="M2 12h20M12 2a15.3 15.3 0 0 1 4 9 15.3 15.3 0 0 1-4 9 15.3 15.3 0 0 1-4-9 15.3 15.3 0 0 1 4-9z" />
            </svg>
            {{ t('auth.browseFirst') }}
          </button>
          <button type="button" class="auth-panel__footer-btn" @click="openSupport">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M3 11h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H3v-7z" />
              <path d="M21 11h-3a2 2 0 0 0-2 2v3a2 2 0 0 0 2 2h3v-7z" />
              <path d="M8 14v-1a4 4 0 0 1 8 0v1" />
            </svg>
            {{ t('auth.onlineSupport') }}
          </button>
        </div>
      </div>
      <button type="button" class="auth-shell__close" aria-label="close" @click="closeLogin">×</button>
    </div>
    <SliderCaptcha
      :open="showCaptcha"
      @close="showCaptcha = false"
      @success="onCaptchaSuccess"
    />
  </Teleport>
</template>

<style scoped lang="scss">
@import '@/styles/auth-panel.scss';
</style>
