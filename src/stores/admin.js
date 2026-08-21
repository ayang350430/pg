import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { adminApi, TOKEN_KEY } from '@/api/admin'

const MODULE_LABELS = {
  dashboard: '数据中心',
  banners: '轮播图',
  cashback: '充值返现',
  first_deposit: '首存活动',
  vip: '会员等级',
  activities: '活动管理',
  deposits: '充值记录',
  withdrawals: '提现记录',
  locales: '多语言',
  display_currency: '默认金额',
  permissions: '账号权限',
  users: '前台用户',
  team: '代理中心',
  support: '客服配置',
  logs: '日志管理',
}

/** 与 backend/constants/adminModules.mjs 保持一致 */
const ALL_ADMIN_MODULE_KEYS = [
  'dashboard',
  'team',
  'banners',
  'cashback',
  'first_deposit',
  'vip',
  'activities',
  'deposits',
  'withdrawals',
  'locales',
  'display_currency',
  'users',
  'support',
  'logs',
  'permissions',
]

function modulesFromKeys(keys = []) {
  return keys.map((key) => ({ key, label: MODULE_LABELS[key] || key }))
}

function normalizeModules(raw = []) {
  if (!Array.isArray(raw)) return []
  return raw.map((m) => {
    if (typeof m === 'string') return { key: m, label: MODULE_LABELS[m] || m }
    if (m?.key) return { key: m.key, label: m.label || MODULE_LABELS[m.key] || m.key }
    return null
  }).filter(Boolean)
}

/** 管理员始终拥有全部模块；代理按 API 返回的权限列表 */
function resolveModules(adminProfile, apiModules) {
  let list = normalizeModules(
    Array.isArray(apiModules)
      ? apiModules
      : adminProfile?.modules || adminProfile?.permissions || [],
  )
  if (adminProfile?.role === 'admin') {
    const keys = new Set(list.map((m) => m.key))
    for (const key of ALL_ADMIN_MODULE_KEYS) {
      if (!keys.has(key)) {
        list.push({ key, label: MODULE_LABELS[key] || key })
      }
    }
  }
  return list
}

export const useAdminStore = defineStore('admin', () => {
  const token = ref(localStorage.getItem(TOKEN_KEY) || '')
  const admin = ref(null)
  const modules = ref([])

  const isLoggedIn = computed(() => !!token.value)
  const isAdmin = computed(() => admin.value?.role === 'admin')

  function setSession(newToken, profile) {
    token.value = newToken
    admin.value = profile
    localStorage.setItem(TOKEN_KEY, newToken)
  }

  async function login(username, password) {
    const res = await adminApi.login(username, password)
    setSession(res.token, res.admin)
    try {
      await fetchMe()
    } catch {
      modules.value = resolveModules(res.admin, res.admin?.modules)
    }
    return res
  }

  async function fetchMe() {
    if (!token.value) return null
    const res = await adminApi.me()
    admin.value = res.data.admin
    modules.value = resolveModules(res.data.admin, res.data.modules)
    return res.data
  }

  async function ensureSession() {
    if (!token.value) throw new Error('未登录')
    const data = await fetchMe()
    if (!data) throw new Error('未登录')
    return data
  }

  function logout() {
    token.value = ''
    admin.value = null
    modules.value = []
    localStorage.removeItem(TOKEN_KEY)
  }

  function hasModule(key) {
    return modules.value.some((m) => m.key === key)
  }

  if (token.value) {
    fetchMe().catch(() => logout())
  }

  /** 进入后台时刷新模块列表（升级后无需重新登录） */
  async function refreshModules() {
    if (!token.value) return
    try {
      await fetchMe()
    } catch { /* ignore */ }
  }

  return {
    token, admin, modules, isLoggedIn, isAdmin, login, fetchMe, ensureSession, logout, hasModule, refreshModules,
  }
})
