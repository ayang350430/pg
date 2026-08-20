import { Capacitor } from '@capacitor/core'

function trimSlash(value) {
  return String(value || '').replace(/\/+$/, '')
}

function isLocalOrigin(origin) {
  return /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin || '')
}

/** 统一 API 基地址：App 内跟随当前页面域名，避免写死错误 */
export function getApiBase() {
  const configured = import.meta.env.VITE_API_BASE

  if (typeof window !== 'undefined') {
    const origin = window.location?.origin
    if (origin && !isLocalOrigin(origin)) {
      return `${trimSlash(origin)}/api`
    }
  }

  if (Capacitor.isNativePlatform()) {
    const serverUrl = import.meta.env.VITE_APP_SERVER_URL
    if (serverUrl) return `${trimSlash(serverUrl)}/api`
  }

  if (configured && /^https?:\/\//i.test(configured)) {
    return trimSlash(configured)
  }

  if (configured) return trimSlash(configured)

  return '/api'
}
