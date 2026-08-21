<script setup>
import { onMounted, onUnmounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useAdminStore } from '@/stores/admin'
import { useAdminTheme } from '@/composables/useAdminTheme'
import AdminThemeToggle from '@/components/AdminThemeToggle.vue'

const router = useRouter()
const admin = useAdminStore()
const { shellClass } = useAdminTheme()
const username = ref('')
const password = ref('')
const error = ref('')
const loading = ref(false)

onMounted(() => document.documentElement.classList.add('pg-admin'))
onUnmounted(() => document.documentElement.classList.remove('pg-admin'))

async function submit() {
  loading.value = true
  error.value = ''
  try {
    await admin.login(username.value, password.value)
    const first = admin.modules[0]
    const pathMap = {
      dashboard: '/admin/dashboard',
      banners: '/admin/banners',
      cashback: '/admin/cashback',
      first_deposit: '/admin/first-deposit',
      vip: '/admin/vip',
      activities: '/admin/activities',
      deposits: '/admin/deposits',
      withdrawals: '/admin/withdrawals',
      locales: '/admin/locales',
      display_currency: '/admin/display-currency',
      support_chat: '/admin/support-chat',
      logs: '/admin/logs',
      permissions: '/admin/permissions',
    }
    router.replace(pathMap[first?.key] || '/admin/banners')
  } catch (e) {
    error.value = e.message
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <div class="admin-login admin-shell" :class="shellClass">
    <AdminThemeToggle float />
    <div class="admin-login__bg" />
    <div class="admin-login__glow admin-login__glow--1" />
    <div class="admin-login__glow admin-login__glow--2" />

    <form class="admin-login__card" @submit.prevent="submit">
      <div class="admin-login__brand">
        <span class="admin-login__logo">PG</span>
        <div>
          <h1>管理后台</h1>
          <p>管理员 / 代理运营 / 开发人员登录</p>
        </div>
      </div>

      <div class="admin-login__field">
        <label for="adm-user">用户名</label>
        <input id="adm-user" v-model="username" required autocomplete="username" placeholder="请输入用户名" />
      </div>
      <div class="admin-login__field">
        <label for="adm-pass">密码</label>
        <input id="adm-pass" v-model="password" type="password" required autocomplete="current-password" placeholder="请输入密码" />
      </div>

      <p v-if="error" class="admin-login__error">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16">
          <circle cx="12" cy="12" r="10" /><path d="M12 8v4M12 16h.01" />
        </svg>
        {{ error }}
      </p>

      <button class="btn btn--primary btn--block admin-login__submit" type="submit" :disabled="loading">
        <span v-if="loading" class="admin-login__spinner" />
        {{ loading ? '登录中…' : '进入后台' }}
      </button>

    </form>
  </div>
</template>

<style lang="scss">
@import '@/styles/admin.scss';
</style>

<style scoped lang="scss">
.admin-login {
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  position: relative;
  overflow: hidden;
  background: var(--adm-bg);

  &__bg {
    position: absolute;
    inset: 0;
    background:
      radial-gradient(ellipse 60% 40% at 20% 80%, var(--adm-body-glow), transparent),
      radial-gradient(ellipse 50% 40% at 80% 20%, var(--adm-glow-b), transparent),
      var(--adm-bg);
  }

  &__glow {
    position: absolute;
    border-radius: 50%;
    filter: blur(80px);
    pointer-events: none;

    &--1 {
      width: 400px;
      height: 400px;
      top: -100px;
      right: -100px;
      background: var(--adm-glow-a);
    }

    &--2 {
      width: 300px;
      height: 300px;
      bottom: -80px;
      left: -80px;
      background: var(--adm-glow-b);
    }
  }

  &__card {
    position: relative;
    width: 100%;
    max-width: 400px;
    padding: 36px 32px;
    border-radius: 20px;
    background: var(--adm-login-card);
    border: 1px solid var(--adm-login-card-border);
    backdrop-filter: blur(20px);
    box-shadow: var(--adm-login-shadow);
    animation: adm-fade-in 0.5s ease;
  }

  &__brand {
    display: flex;
    align-items: center;
    gap: 14px;
    margin-bottom: 28px;

    h1 {
      font-size: 22px;
      font-weight: 700;
      letter-spacing: -0.02em;
    }

    p {
      font-size: 13px;
      color: var(--adm-text-3);
      margin-top: 4px;
    }
  }

  &__logo {
    width: 48px;
    height: 48px;
    border-radius: 14px;
    background: linear-gradient(145deg, #f0c14b, #b8860b);
    display: flex;
    align-items: center;
    justify-content: center;
    font-weight: 800;
    font-size: 16px;
    color: #1a1408;
    box-shadow: 0 8px 24px rgba(184, 134, 11, 0.4);
  }

  &__field {
    margin-bottom: 16px;

    label {
      display: block;
      font-size: 12px;
      font-weight: 500;
      color: var(--adm-text-2);
      margin-bottom: 6px;
      letter-spacing: 0.02em;
    }
  }

  &__error {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 10px 12px;
    margin-bottom: 14px;
    border-radius: 10px;
    font-size: 13px;
    color: var(--adm-danger);
    background: rgba(248, 113, 113, 0.1);
    border: 1px solid rgba(248, 113, 113, 0.25);
  }

  &__submit {
    margin-top: 8px;
    padding: 13px;
    font-size: 15px;
    border-radius: 12px;
  }

  &__spinner {
    width: 16px;
    height: 16px;
    border: 2px solid rgba(26, 20, 8, 0.25);
    border-top-color: #1a1408;
    border-radius: 50%;
    animation: spin 0.7s linear infinite;
  }

  &__hint {
    margin-top: 20px;
    font-size: 11px;
    color: var(--adm-text-3);
    text-align: center;
    line-height: 1.6;
  }
}

@keyframes adm-fade-in {
  from { opacity: 0; transform: translateY(16px); }
  to { opacity: 1; transform: translateY(0); }
}

@keyframes spin {
  to { transform: rotate(360deg); }
}
</style>
