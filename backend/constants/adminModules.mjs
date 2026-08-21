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
  { key: ADMIN_MODULES.PERMISSIONS, label: '账号权限' },
]

export const ADMIN_ROLES = {
  ADMIN: 'admin',
  AGENT: 'agent',
  CS: 'cs',
}

export function allModuleKeys() {
  return ADMIN_MODULE_LIST.map((m) => m.key)
}

export function modulesForRole(role, permissions = []) {
  if (role === ADMIN_ROLES.ADMIN) return allModuleKeys()
  // 客服身份：只能看在线客服工作台
  if (role === ADMIN_ROLES.CS) return [ADMIN_MODULES.SUPPORT_CHAT]
  return permissions.filter(
    (k) => allModuleKeys().includes(k)
      && k !== ADMIN_MODULES.PERMISSIONS
      && k !== ADMIN_MODULES.SUPPORT_CHAT,
  )
}
