<script setup>
import { ref, onMounted } from 'vue'
import { useRouter, RouterLink, useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useAuthStore } from '@/stores'
import { showRegisterSuccess } from '@/composables/useRegisterSuccess'
import BrandLogo from '@/components/BrandLogo.vue'

const router = useRouter()
const route = useRoute()
const { t } = useI18n()
const auth = useAuthStore()

const form = ref({
  username: '',
  password: '',
  confirmPassword: '',
  firstName: '',
  lastName: '',
  phone: '',
  invitationCode: '',
})
const loading = ref(false)
const error = ref('')

onMounted(() => {
  if (route.query.code) form.value.invitationCode = route.query.code
})

async function handleRegister() {
  error.value = ''
  if (!String(form.value.firstName || '').trim() || !String(form.value.lastName || '').trim()) {
    error.value = t('auth.nameRequired')
    return
  }
  const phoneDigits = String(form.value.phone || '').replace(/\D/g, '')
  if (phoneDigits.length < 8) {
    error.value = t('auth.phoneRequired')
    return
  }
  if (form.value.password !== form.value.confirmPassword) {
    error.value = 'Passwords do not match'
    return
  }
  loading.value = true
  try {
    await auth.register(form.value)
    showRegisterSuccess()
    router.push('/')
  } catch (e) {
    error.value = e.message
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <div class="auth-page">
    <div class="auth-page__card">
      <div class="auth-page__logo">
        <BrandLogo variant="icon" :height="56" />
      </div>
      <h1 class="auth-page__title">{{ t('auth.register') }}</h1>

      <form class="auth-page__form" @submit.prevent="handleRegister">
        <label>
          <span class="auth-page__label">{{ t('auth.username') }}</span>
          <input v-model="form.username" type="text" required />
        </label>
        <label>
          <span class="auth-page__label">{{ t('auth.firstName') }}</span>
          <input v-model="form.firstName" type="text" required autocomplete="given-name" />
        </label>
        <label>
          <span class="auth-page__label">{{ t('auth.lastName') }}</span>
          <input v-model="form.lastName" type="text" required autocomplete="family-name" />
        </label>
        <label>
          <span class="auth-page__label">{{ t('auth.phone') }}</span>
          <input v-model="form.phone" type="tel" :placeholder="t('auth.phonePlaceholder')" required autocomplete="tel" />
        </label>
        <label>
          <span class="auth-page__label">{{ t('auth.password') }}</span>
          <input v-model="form.password" type="password" required />
        </label>
        <label>
          <span class="auth-page__label">{{ t('auth.confirmPassword') }}</span>
          <input v-model="form.confirmPassword" type="password" required />
        </label>
        <label>
          <span class="auth-page__label">{{ t('invite.code') }}</span>
          <input v-model="form.invitationCode" type="text" :placeholder="t('invite.codeOptional')" />
        </label>
        <p v-if="error" class="error-msg">{{ error }}</p>
        <button class="btn btn--primary btn--block" type="submit" :disabled="loading">
          {{ loading ? t('common.loading') : t('auth.register') }}
        </button>
      </form>

      <p class="auth-page__footer text-muted">
        {{ t('auth.hasAccount') }}
        <RouterLink to="/login" class="text-accent">{{ t('auth.login') }}</RouterLink>
      </p>
    </div>
  </div>
</template>

<style scoped lang="scss">
.auth-page {
  min-height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  background: #fff;

  &__card {
    width: 100%;
    max-width: 400px;
    background: var(--bg-card);
    border: 1px solid var(--border);
    border-radius: var(--radius);
    padding: 32px 28px;
    text-align: center;
  }

  &__logo {
    margin: 0 auto 12px;
    display: flex;
    justify-content: center;
  }

  &__title {
    font-size: 22px;
    margin-bottom: 24px;
  }

  &__form {
    display: flex;
    flex-direction: column;
    gap: 14px;
    text-align: left;
  }

  &__label {
    display: block;
    font-size: 13px;
    color: var(--text-secondary);
    margin-bottom: 6px;
  }

  &__footer {
    margin-top: 20px;
    font-size: 14px;
  }
}
</style>
