import { Capacitor } from '@capacitor/core'

export function detectPlatform() {
  if (typeof navigator === 'undefined') return 'desktop'
  const ua = navigator.userAgent || ''
  if (/iphone|ipad|ipod/i.test(ua)) return 'ios'
  if (/android/i.test(ua)) return 'android'
  return 'desktop'
}

export function isStandaloneApp() {
  if (typeof window === 'undefined') return false
  if (Capacitor.isNativePlatform()) return true
  return window.matchMedia('(display-mode: standalone)').matches
    || window.navigator.standalone === true
}
