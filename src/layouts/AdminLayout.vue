<script setup>
import { computed, onMounted, onUnmounted, watch } from 'vue'
import { useRoute, useRouter, RouterView } from 'vue-router'
import { ElConfigProvider } from 'element-plus'
import zhCn from 'element-plus/es/locale/lang/zh-cn'
import { useAdminStore } from '@/stores/admin'
import { useAdminTheme } from '@/composables/useAdminTheme'
import AdminThemeToggle from '@/components/AdminThemeToggle.vue'
import 'element-plus/dist/index.css'
import 'element-plus/theme-chalk/dark/css-vars.css'
import '@/styles/admin-element.scss'

const route = useRoute()
const router = useRouter()
const admin = useAdminStore()
const { isDark, shellClass } = useAdminTheme()
const elementLocale = zhCn

function syncElementDark() {
  document.documentElement.classList.toggle('dark', isDark.value)
  document.documentElement.classList.add('pg-admin')
}

watch(isDark, syncElementDark, { immediate: true })

onMounted(() => {
  syncElementDark()
  admin.refreshModules()
})

onUnmounted(() => {
  document.documentElement.classList.remove('dark')
  document.documentElement.classList.remove('pg-admin')
})

const moduleRoutes = {
  dashboard: { path: '/admin/dashboard', label: '数据中心', icon: 'chart' },
  banners: { path: '/admin/banners', label: '轮播图', icon: 'banner' },
  cashback: { path: '/admin/cashback', label: '充值返现', icon: 'cashback' },
  first_deposit: { path: '/admin/first-deposit', label: '首存活动', icon: 'gift' },
  vip: { path: '/admin/vip', label: '会员等级', icon: 'vip' },
  activities: { path: '/admin/activities', label: '活动管理', icon: 'event' },
  deposits: { path: '/admin/deposits', label: '充值记录', icon: 'wallet' },
  withdrawals: { path: '/admin/withdrawals', label: '提现记录', icon: 'wallet' },
  locales: { path: '/admin/locales', label: '多语言', icon: 'locale' },
  display_currency: { path: '/admin/display-currency', label: '默认金额', icon: 'currency' },
  users: { path: '/admin/users', label: '前台用户', icon: 'users' },
  payment: { path: '/admin/payment', label: '充值配置', icon: 'wallet' },
  team: { path: '/admin/team', label: '代理中心', icon: 'team' },
  support: { path: '/admin/support', label: '客服配置', icon: 'support' },
  support_chat: { path: '/admin/support-chat', label: '在线客服', icon: 'support' },
  logs: { path: '/admin/logs', label: '日志管理', icon: 'logs' },
  permissions: { path: '/admin/permissions', label: '账号权限', icon: 'shield' },
}

const navItems = computed(() => {
  const order = ['dashboard', 'team', 'banners', 'home_announcement', 'cashback', 'first_deposit', 'vip', 'activities', 'deposits', 'withdrawals', 'locales', 'display_currency', 'users', 'payment', 'support_chat', 'support', 'logs', 'permissions']
  const items = admin.modules
    .map((m) => ({
      key: m.key,
      label: m.label || moduleRoutes[m.key]?.label,
      path: moduleRoutes[m.key]?.path,
      icon: moduleRoutes[m.key]?.icon,
    }))
    .filter((m) => m.path)
  if (admin.hasModule('banners')) {
    items.push({
      key: 'home_announcement',
      label: '首页公告',
      path: '/admin/home-announcement',
      icon: 'banner',
    })
  }
  if (admin.hasModule('users')) {
    items.push({
      key: 'payment',
      label: '充值配置',
      path: '/admin/payment',
      icon: 'wallet',
    })
  }
  items.sort((a, b) => {
    const ia = order.indexOf(a.key)
    const ib = order.indexOf(b.key)
    return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib)
  })
  return items
})

const pageTitle = computed(() => {
  const item = navItems.value.find((i) => i.path === route.path)
  return item?.label || '控制台'
})

const roleLabel = computed(() => {
  const role = admin.admin?.role
  if (role === 'admin') return '管理员'
  if (role === 'cs') return '客服'
  if (role === 'developer') return '开发人员'
  return '代理运营'
})

async function onLogout() {
  try { await import('@/api/admin').then((m) => m.adminApi.logout()) } catch { /* ignore */ }
  admin.logout()
  router.push('/admin/login')
}
</script>

<template>
  <ElConfigProvider :locale="elementLocale">
  <div class="admin-layout admin-shell" :class="shellClass">
    <aside class="admin-layout__sidebar">
      <div class="admin-layout__brand">
        <span class="admin-layout__logo">PG</span>
        <div>
          <strong>PG 控制台</strong>
          <small>Operations Desk</small>
        </div>
      </div>

      <div class="admin-layout__profile">
        <div class="admin-layout__avatar">{{ (admin.admin?.username || 'A').slice(0, 1).toUpperCase() }}</div>
        <div class="admin-layout__profile-info">
          <span class="admin-layout__name">{{ admin.admin?.username }}</span>
          <span class="admin-layout__role">{{ roleLabel }}</span>
        </div>
      </div>

      <nav class="admin-layout__nav">
        <RouterLink
          v-for="item in navItems"
          :key="item.key"
          :to="item.path"
          class="admin-layout__nav-item"
          :class="{ active: route.path === item.path }"
        >
          <svg class="admin-layout__nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
            <template v-if="item.icon === 'chart'">
              <path d="M4 19V5M4 19h16" /><path d="M8 16v-5M12 16V8M16 16v-8M20 16v-3" />
            </template>
            <template v-else-if="item.icon === 'banner'">
              <rect x="3" y="5" width="18" height="14" rx="2" /><circle cx="8.5" cy="10.5" r="1.5" /><path d="M21 15l-5-5L5 19" />
            </template>
            <template v-else-if="item.icon === 'cashback'">
              <path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
            </template>
            <template v-else-if="item.icon === 'gift'">
              <rect x="3" y="8" width="18" height="13" rx="2" /><path d="M12 8V21M12 8a4 4 0 0 0 4-4M12 8a4 4 0 0 1-4-4M7 8h10" />
            </template>
            <template v-else-if="item.icon === 'vip'">
              <path d="M12 2l3 7h7l-5.5 4.5L18 21l-6-4-6 4 1.5-7.5L2 9h7z" />
            </template>
            <template v-else-if="item.icon === 'event'">
              <rect x="3" y="4" width="18" height="18" rx="2" /><path d="M16 2v4M8 2v4M3 10h18" />
            </template>
            <template v-else-if="item.icon === 'wallet'">
              <path d="M19 7H5a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2z" /><path d="M16 13h.01M19 13h.01" />
            </template>
            <template v-else-if="item.icon === 'locale'">
              <circle cx="12" cy="12" r="10" /><path d="M2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
            </template>
            <template v-else-if="item.icon === 'currency'">
              <circle cx="12" cy="12" r="9" /><path d="M12 7v10M9.5 9.5c.6-.9 1.5-1.3 2.5-1.3 1.4 0 2.5.8 2.5 2.1 0 2.4-5 1.6-5 4.2 0 1.2 1.1 2.1 2.6 2.1 1.1 0 2-.5 2.5-1.3" />
            </template>
            <template v-else-if="item.icon === 'users'">
              <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
            </template>
            <template v-else-if="item.icon === 'team'">
              <circle cx="12" cy="5" r="2" /><circle cx="6" cy="12" r="2" /><circle cx="18" cy="12" r="2" /><circle cx="9" cy="19" r="2" /><circle cx="15" cy="19" r="2" /><path d="M12 7v3M8.5 13.5L10 17M15.5 13.5L14 17M9 12h6" />
            </template>
            <template v-else-if="item.icon === 'support'">
              <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
            </template>
            <template v-else-if="item.icon === 'logs'">
              <path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" />
            </template>
            <template v-else>
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
            </template>
          </svg>
          {{ item.label }}
        </RouterLink>
      </nav>

      <div class="admin-layout__footer">
        <button type="button" class="admin-layout__logout" @click="onLogout">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" width="16" height="16">
            <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" />
          </svg>
          退出登录
        </button>
        <a href="/" class="admin-layout__home">← 返回前台</a>
      </div>
    </aside>

    <div class="admin-layout__body">
      <header class="admin-layout__header">
        <div>
          <h1 class="admin-layout__title">{{ pageTitle }}</h1>
          <p class="admin-layout__breadcrumb">后台 / {{ pageTitle }}</p>
        </div>
        <div class="admin-layout__header-meta">
          <AdminThemeToggle />
          <span class="admin-layout__chip">{{ roleLabel }}</span>
        </div>
      </header>
      <main class="admin-layout__main">
        <RouterView />
      </main>
    </div>
  </div>
  </ElConfigProvider>
</template>

<style lang="scss">
@import '@/styles/admin.scss';
</style>

<style scoped lang="scss">
.admin-layout {
  display: flex;
  min-height: 100vh;
  background: var(--adm-bg);
  color: var(--adm-text);

  &__sidebar {
    width: 248px;
    flex-shrink: 0;
    background: var(--adm-sidebar);
    border-right: 1px solid var(--adm-card-border);
    display: flex;
    flex-direction: column;
    padding: 18px 12px;
    position: sticky;
    top: 0;
    height: 100vh;
  }

  &__brand {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 6px 10px 18px;
    border-bottom: 1px solid var(--adm-card-border);
    margin-bottom: 14px;

    strong {
      display: block;
      font-size: 15px;
      font-weight: 700;
      letter-spacing: -0.02em;
    }

    small {
      font-size: 10px;
      color: var(--adm-text-3);
      text-transform: uppercase;
      letter-spacing: 0.1em;
    }
  }

  &__logo {
    width: 40px;
    height: 40px;
    border-radius: 12px;
    background: linear-gradient(145deg, #f0c14b 0%, #b8860b 100%);
    display: flex;
    align-items: center;
    justify-content: center;
    font-weight: 800;
    font-size: 13px;
    color: #1a1408;
    box-shadow: 0 6px 18px rgba(184, 134, 11, 0.35);
  }

  &__profile {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 10px 12px;
    margin-bottom: 14px;
    border-radius: 12px;
    background: var(--adm-card);
    border: 1px solid var(--adm-card-border);
  }

  &__avatar {
    width: 36px;
    height: 36px;
    border-radius: 10px;
    background: linear-gradient(135deg, var(--adm-gold-bright), var(--adm-gold));
    color: #1a1408;
    font-weight: 700;
    font-size: 15px;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }

  &__profile-info {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }

  &__name {
    font-size: 13px;
    font-weight: 600;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &__role {
    font-size: 11px;
    color: var(--adm-text-3);
    margin-top: 2px;
  }

  &__nav {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 3px;
    overflow-y: auto;
    padding-right: 2px;
  }

  &__nav-item {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 10px 12px;
    border-radius: 10px;
    font-size: 13px;
    font-weight: 500;
    color: var(--adm-text-2);
    transition: background 0.15s, color 0.15s, border-color 0.15s;
    border: 1px solid transparent;

    &:hover {
      color: var(--adm-text);
      background: var(--adm-nav-hover);
    }

    &.active {
      color: var(--adm-nav-active-text);
      background: var(--adm-accent-dim);
      border-color: var(--adm-nav-active-border);
      box-shadow: inset 3px 0 0 var(--adm-gold);
      font-weight: 600;
    }
  }

  &__nav-icon {
    width: 17px;
    height: 17px;
    flex-shrink: 0;
    opacity: 0.8;
  }

  &__footer {
    margin-top: auto;
    padding-top: 14px;
    border-top: 1px solid var(--adm-card-border);
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  &__logout {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    padding: 10px;
    border-radius: 10px;
    border: 1px solid rgba(240, 113, 120, 0.22);
    background: rgba(240, 113, 120, 0.07);
    color: var(--adm-danger);
    font-size: 13px;
    font-weight: 500;
    transition: background 0.2s;

    &:hover {
      background: rgba(240, 113, 120, 0.14);
    }
  }

  &__home {
    font-size: 12px;
    color: var(--adm-text-3);
    text-align: center;
    transition: color 0.2s;

    &:hover { color: var(--adm-text-2); }
  }

  &__body {
    flex: 1;
    display: flex;
    flex-direction: column;
    min-width: 0;
    background:
      radial-gradient(ellipse 70% 40% at 50% -10%, var(--adm-body-glow), transparent),
      var(--adm-bg);
  }

  &__header-meta {
    display: flex;
    align-items: center;
    gap: 10px;
  }

  &__header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 16px 28px;
    flex-shrink: 0;
    position: sticky;
    top: 0;
    z-index: 20;
    background: var(--adm-header-bg);
    backdrop-filter: blur(14px);
    border-bottom: 1px solid var(--adm-card-border);
  }

  &__title {
    font-size: 18px;
    font-weight: 700;
    letter-spacing: -0.02em;
  }

  &__breadcrumb {
    font-size: 12px;
    color: var(--adm-text-3);
    margin-top: 3px;
  }

  &__chip {
    padding: 6px 12px;
    border-radius: 999px;
    font-size: 12px;
    font-weight: 500;
    background: var(--adm-gold-dim);
    border: 1px solid rgba(123, 97, 199, 0.28);
    color: var(--adm-nav-active-text);
  }

  &__main {
    flex: 1;
    padding: 20px 28px 36px;
    overflow: auto;
  }
}

@media (max-width: 768px) {
  .admin-layout {
    flex-direction: column;

    &__sidebar {
      width: 100%;
      height: auto;
      position: relative;
      padding: 14px;
    }

    &__nav {
      flex-direction: row;
      flex-wrap: wrap;
      max-height: none;
    }

    &__nav-item {
      flex: 1 1 auto;
      min-width: 120px;
    }

    &__footer { display: none; }

    &__header,
    &__main {
      padding-left: 16px;
      padding-right: 16px;
    }

    &__header {
      position: relative;
    }
  }
}
</style>
