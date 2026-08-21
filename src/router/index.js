import { createRouter, createWebHistory } from 'vue-router'
import { useAuthStore } from '@/stores'
import { useAdminStore } from '@/stores/admin'
import { openLogin } from '@/composables/useAuthModal'
import { authNotice } from '@/composables/useAuthNotice'
import { isBannedMessage, normalizeBannedMessage } from '@/utils/sessionGuard'
import { isRegisterInvitePath, parseRegisterInviteCode } from '@/utils/inviteRoute'

const ADMIN_PATH_MAP = {
  banners: '/admin/banners',
  home_announcement: '/admin/home-announcement',
  cashback: '/admin/cashback',
  first_deposit: '/admin/first-deposit',
  vip: '/admin/vip',
  activities: '/admin/activities',
  deposits: '/admin/deposits',
  withdrawals: '/admin/withdrawals',
  locales: '/admin/locales',
  display_currency: '/admin/display-currency',
  users: '/admin/users',
  payment: '/admin/payment',
  dashboard: '/admin/dashboard',
  team: '/admin/team',
  support: '/admin/support',
  support_chat: '/admin/support-chat',
  logs: '/admin/logs',
  permissions: '/admin/permissions',
}

function adminHomePath(adminStore) {
  if (adminStore.admin?.role === 'cs' && adminStore.hasModule('support_chat')) {
    return '/admin/support-chat'
  }
  if (adminStore.admin?.role === 'developer' && adminStore.hasModule('logs')) {
    return '/admin/logs'
  }
  if (adminStore.admin?.role === 'agent' && adminStore.hasModule('team')) {
    return '/admin/team'
  }
  const first = adminStore.modules.find((m) => ADMIN_PATH_MAP[m.key])
  return ADMIN_PATH_MAP[first?.key] || '/admin/team'
}

const routes = [
  {
    path: '/login',
    name: 'Login',
    component: () => import('@/views/LoginView.vue'),
    meta: { guest: true },
  },
  {
    path: '/register',
    name: 'Register',
    component: () => import('@/views/RegisterView.vue'),
    meta: { guest: true },
  },
  {
    path: '/',
    component: () => import('@/layouts/MainLayout.vue'),
    children: [
      { path: '', name: 'Home', component: () => import('@/views/HomeView.vue') },
      { path: 'lobby', name: 'SlotsLobby', component: () => import('@/views/SlotsLobbyView.vue') },
      { path: 'invite', name: 'Invite', component: () => import('@/views/InviteView.vue'), meta: { requiresAuth: true } },
      { path: 'partnership', component: () => import('@/layouts/PartnershipLayout.vue'), meta: { requiresAuth: true }, children: [
        { path: '', name: 'PartnershipHall', component: () => import('@/views/PartnershipHallView.vue') },
        { path: 'members', name: 'PartnershipMembers', component: () => import('@/views/PartnershipMembersView.vue') },
        { path: 'rules', name: 'PartnershipRules', component: () => import('@/views/PartnershipRulesView.vue') },
      ] },
      { path: 'events', name: 'Events', component: () => import('@/views/EventsView.vue') },
      { path: 'events/:id', name: 'EventDetail', component: () => import('@/views/EventDetailView.vue') },
      { path: 'vip', name: 'Vip', component: () => import('@/views/VipView.vue') },
      { path: 'profile', name: 'Profile', component: () => import('@/views/ProfileView.vue'), meta: { requiresAuth: true } },
      { path: 'account', name: 'Account', component: () => import('@/views/AccountView.vue'), meta: { requiresAuth: true } },
      { path: 'deposit', name: 'Deposit', component: () => import('@/views/DepositView.vue'), meta: { requiresAuth: true } },
      { path: 'play-record', name: 'PlayRecord', component: () => import('@/views/PlayRecordView.vue'), meta: { requiresAuth: true } },
      { path: 'rebate', name: 'Rebate', component: () => import('@/views/RebateView.vue'), meta: { requiresAuth: true } },
      { path: 'bind', name: 'Bind', component: () => import('@/views/BindView.vue'), meta: { requiresAuth: true } },
      { path: 'settings', name: 'Settings', component: () => import('@/views/SettingsView.vue'), meta: { requiresAuth: true } },
      { path: 'notices', name: 'Notices', component: () => import('@/views/NoticeView.vue') },
      { path: 'cms/:type', name: 'Cms', component: () => import('@/views/CmsPageView.vue') },
      { path: 'play/:id', name: 'GamePlay', component: () => import('@/views/GamePlayView.vue'), meta: { requiresAuth: true } },
      { path: 'frame', name: 'Frame', component: () => import('@/views/FrameView.vue') },
      { path: 'wallet', redirect: '/deposit' },
      { path: 'promotions', redirect: '/events' },
    ],
  },
  {
    path: '/admin/login',
    name: 'AdminLogin',
    component: () => import('@/views/admin/AdminLogin.vue'),
    meta: { adminGuest: true },
  },
  {
    path: '/admin',
    component: () => import('@/layouts/AdminLayout.vue'),
    meta: { requiresAdmin: true },
    children: [
      { path: '', redirect: '/admin/dashboard' },
      { path: 'dashboard', name: 'AdminDashboard', component: () => import('@/views/admin/AdminDashboard.vue'), meta: { adminModule: 'dashboard' } },
      { path: 'banners', name: 'AdminBanners', component: () => import('@/views/admin/AdminBanners.vue'), meta: { adminModule: 'banners' } },
      { path: 'home-announcement', name: 'AdminHomeAnnouncement', component: () => import('@/views/admin/AdminHomeAnnouncement.vue'), meta: { adminModule: 'banners' } },
      { path: 'cashback', name: 'AdminCashback', component: () => import('@/views/admin/AdminCashback.vue'), meta: { adminModule: 'cashback' } },
      { path: 'first-deposit', name: 'AdminFirstDeposit', component: () => import('@/views/admin/AdminFirstDeposit.vue'), meta: { adminModule: 'first_deposit' } },
      { path: 'vip', name: 'AdminVip', component: () => import('@/views/admin/AdminVip.vue'), meta: { adminModule: 'vip' } },
      { path: 'activities', name: 'AdminActivities', component: () => import('@/views/admin/AdminActivities.vue'), meta: { adminModule: 'activities' } },
      { path: 'deposits', name: 'AdminDeposits', component: () => import('@/views/admin/AdminDeposits.vue'), meta: { adminModule: 'deposits' } },
      { path: 'withdrawals', name: 'AdminWithdrawals', component: () => import('@/views/admin/AdminWithdrawals.vue'), meta: { adminModule: 'withdrawals' } },
      { path: 'locales', name: 'AdminLocales', component: () => import('@/views/admin/AdminLocales.vue'), meta: { adminModule: 'locales' } },
      { path: 'display-currency', name: 'AdminDisplayCurrency', component: () => import('@/views/admin/AdminDisplayCurrency.vue'), meta: { adminModule: 'display_currency' } },
      { path: 'users', name: 'AdminUsers', component: () => import('@/views/admin/AdminUsers.vue'), meta: { adminModule: 'users' } },
      { path: 'payment', name: 'AdminPayment', component: () => import('@/views/admin/AdminPayment.vue'), meta: { adminModule: 'users' } },
      { path: 'team', name: 'AdminTeam', component: () => import('@/views/admin/AdminTeam.vue'), meta: { adminModule: 'team' } },
      { path: 'support', name: 'AdminSupport', component: () => import('@/views/admin/AdminSupport.vue'), meta: { adminModule: 'support' } },
      { path: 'support-chat', name: 'AdminSupportChat', component: () => import('@/views/admin/AdminSupportChat.vue'), meta: { adminModule: 'support_chat' } },
      { path: 'logs', name: 'AdminLogs', component: () => import('@/views/admin/AdminLogs.vue'), meta: { adminModule: 'logs' } },
      { path: 'permissions', name: 'AdminPermissions', component: () => import('@/views/admin/AdminPermissions.vue'), meta: { adminModule: 'permissions' } },
    ],
  },
]

const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior: () => ({ top: 0 }),
})

function redirectRequiresAuthHome(fallbackMessage = '') {
  const notice = authNotice.value || fallbackMessage
  const hint = isBannedMessage(notice) ? normalizeBannedMessage(notice) : notice
  openLogin('login', hint)
  return { name: 'Home' }
}

router.beforeEach(async (to) => {
  const auth = useAuthStore()
  const adminStore = useAdminStore()

  if (to.path.startsWith('/admin')) {
    if (to.meta.adminGuest) {
      if (adminStore.isLoggedIn) {
        try {
          await adminStore.ensureSession()
        } catch {
          return true
        }
        return adminHomePath(adminStore)
      }
      return true
    }
    if (to.meta.requiresAdmin) {
      if (!adminStore.isLoggedIn) return { name: 'AdminLogin' }
      try {
        await adminStore.ensureSession()
      } catch {
        return { name: 'AdminLogin' }
      }
      const mod = to.meta.adminModule
      if (mod && !adminStore.hasModule(mod)) {
        return adminHomePath(adminStore)
      }
    }
    return true
  }

  if (isRegisterInvitePath(to.path)) {
    const code = parseRegisterInviteCode(to)
    if (auth.isLoggedIn) {
      try {
        await auth.ensureSession()
      } catch {
        /* session invalid — fall through to register modal */
      }
      if (auth.isLoggedIn) return { name: 'Home', replace: true }
    }
    openLogin('register', '', code)
    return {
      name: 'Home',
      query: code ? { code } : {},
      replace: true,
    }
  }

  if (to.meta.guest && auth.isLoggedIn) {
    try {
      await auth.ensureSession()
      return { name: 'Home' }
    } catch {
      return true
    }
  }

  if (to.meta.requiresAuth) {
    if (!auth.isLoggedIn) return redirectRequiresAuthHome()
    // 进游戏等页：有 token 即放行，不阻塞等 profile（跨境会卡在大厅像“点了没反应”）
    if (to.name === 'GamePlay') {
      auth.ensureSession({ soft: true }).catch(() => {})
      return true
    }
    try {
      await auth.ensureSession({ soft: true })
    } catch (e) {
      if (e?.status === 401 || e?.status === 403 || isBannedMessage(e?.message)) {
        return redirectRequiresAuthHome(e?.message || '')
      }
    }
  }

  return true
})

export default router
