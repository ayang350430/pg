export const ADMIN_MODULES = {
  BANNERS: 'banners',
  CASHBACK: 'cashback',
  FIRST_DEPOSIT: 'first_deposit',
  VIP: 'vip',
  ACTIVITIES: 'activities',
  DEPOSITS: 'deposits',
  WITHDRAWALS: 'withdrawals',
  LOCALES: 'locales',
  DISPLAY_CURRENCY: 'display_currency',
  USERS: 'users',
  SUPPORT: 'support',
  SUPPORT_CHAT: 'support_chat',
  PERMISSIONS: 'permissions',
  LOGS: 'logs',
  TEAM: 'team',
  DASHBOARD: 'dashboard',
}

export const ADMIN_MODULE_LIST = [
  { key: ADMIN_MODULES.DASHBOARD, label: '数据中心' },
  { key: ADMIN_MODULES.TEAM, label: '代理中心' },
  { key: ADMIN_MODULES.BANNERS, label: '轮播图' },
  { key: ADMIN_MODULES.CASHBACK, label: '充值返现' },
  { key: ADMIN_MODULES.FIRST_DEPOSIT, label: '首存活动' },
  { key: ADMIN_MODULES.VIP, label: '会员等级' },
  { key: ADMIN_MODULES.ACTIVITIES, label: '活动管理' },
  { key: ADMIN_MODULES.DEPOSITS, label: '充值记录' },
  { key: ADMIN_MODULES.WITHDRAWALS, label: '提现记录' },
  { key: ADMIN_MODULES.LOCALES, label: '多语言' },
  { key: ADMIN_MODULES.DISPLAY_CURRENCY, label: '默认金额' },
  { key: ADMIN_MODULES.USERS, label: '前台用户' },
  { key: ADMIN_MODULES.SUPPORT, label: '客服配置' },
  { key: ADMIN_MODULES.SUPPORT_CHAT, label: '在线客服' },
  { key: ADMIN_MODULES.LOGS, label: '日志管理' },
  { key: ADMIN_MODULES.PERMISSIONS, label: '账号权限' },
]

export const ADMIN_ROLES = {
  ADMIN: 'admin',
  AGENT: 'agent',
  CS: 'cs',
  DEVELOPER: 'developer',
}

const STAFF_CREATE_ROLES = [ADMIN_ROLES.AGENT, ADMIN_ROLES.CS, ADMIN_ROLES.DEVELOPER]

export function isCreatableStaffRole(role) {
  return STAFF_CREATE_ROLES.includes(role)
}

export function allModuleKeys() {
  return ADMIN_MODULE_LIST.map((m) => m.key)
}

function assignableKeysForRole(role) {
  if (role === ADMIN_ROLES.ADMIN) return allModuleKeys()
  if (role === ADMIN_ROLES.CS) return [ADMIN_MODULES.SUPPORT_CHAT]
  const deny = new Set([ADMIN_MODULES.PERMISSIONS, ADMIN_MODULES.SUPPORT_CHAT])
  if (role !== ADMIN_ROLES.DEVELOPER) deny.add(ADMIN_MODULES.LOGS)
  return allModuleKeys().filter((k) => !deny.has(k))
}

export function sanitizeStaffPermissions(role, permissions = []) {
  if (role === ADMIN_ROLES.ADMIN) return allModuleKeys()
  if (role === ADMIN_ROLES.CS) return [ADMIN_MODULES.SUPPORT_CHAT]
  const allow = new Set(assignableKeysForRole(role))
  return (permissions || []).filter((k) => allow.has(k))
}

export function modulesForRole(role, permissions = []) {
  return sanitizeStaffPermissions(role, permissions)
}
