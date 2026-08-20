import { showAuthNotice } from '@/composables/useAuthNotice'

export const USER_BANNED_MESSAGE = '账号已被封禁，请联系客服'

let userLogoutBusy = false
let adminLogoutBusy = false

export function isUserAuthRequest(url = '') {
  return /\/auth\/(login|register)/.test(url)
}

export function isAdminLoginRequest(url = '') {
  return /\/admin\/auth\/login/.test(url)
}

export function isBannedMessage(message = '') {
  return /封禁/.test(String(message))
}

export function shouldForceUserLogout(status, message = '') {
  if (isBannedMessage(message)) return true
  // 仅明确鉴权失败才踢下线；超时/断网没有 status，绝不能清登录态
  if (status === 401) return true
  if (status === 403 && isBannedMessage(message)) return true
  return false
}

export function shouldForceAdminLogout(status, url = '') {
  if (status !== 401) return false
  if (isAdminLoginRequest(url)) return false
  return true
}

export async function forceUserLogout({ reason, openLoginModal = false } = {}) {
  if (userLogoutBusy) return
  userLogoutBusy = true
  try {
    const { useAuthStore } = await import('@/stores')
    const auth = useAuthStore()
    if (!auth.isLoggedIn && !reason) return
    auth.logout()
    const text = reason || ''
    if (text) showAuthNotice(text)
    if (openLoginModal || isBannedMessage(text)) {
      const { openLogin } = await import('@/composables/useAuthModal')
      openLogin('login', isBannedMessage(text) ? normalizeBannedMessage(text) : text)
    }
  } finally {
    setTimeout(() => { userLogoutBusy = false }, 300)
  }
}

export async function forceAdminLogout({ reason } = {}) {
  if (adminLogoutBusy) return
  adminLogoutBusy = true
  try {
    const { useAdminStore } = await import('@/stores/admin')
    const admin = useAdminStore()
    if (!admin.isLoggedIn && !reason) return
    admin.logout()
    if (reason) showAuthNotice(reason)
    const { default: router } = await import('@/router')
    const route = router.currentRoute.value
    if (route.path.startsWith('/admin') && route.name !== 'AdminLogin') {
      await router.replace({ name: 'AdminLogin' })
    }
  } finally {
    setTimeout(() => { adminLogoutBusy = false }, 300)
  }
}

export function normalizeBannedMessage(message = '') {
  if (!isBannedMessage(message)) return message
  return message.includes('联系') ? message : USER_BANNED_MESSAGE
}

export function userLogoutReason(status, message = '') {
  if (isBannedMessage(message)) {
    return normalizeBannedMessage(message)
  }
  if (status === 403) {
    return message || USER_BANNED_MESSAGE
  }
  return '登录已过期，请重新登录'
}

export function adminLogoutReason(message = '') {
  return message || '登录已失效，请重新登录后台'
}
