import { ref } from 'vue'
import { detectPlatform, isStandaloneApp } from '@/utils/platform'

export const appInstallModalOpen = ref(false)
export const appInstallModalMode = ref('ios')

const deferredInstallPrompt = ref(null)

export function resolveAndroidApkUrl() {
  const path = import.meta.env.VITE_APP_DOWNLOAD_URL_ANDROID
    || import.meta.env.VITE_APP_DOWNLOAD_URL
    || '/downloads/pg-baxi.apk'

  if (/^https?:\/\//i.test(path)) return path

  if (typeof window !== 'undefined') {
    return new URL(path, window.location.origin).href
  }

  return path
}

export function initAppInstallPrompt() {
  if (typeof window === 'undefined') return
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault()
    deferredInstallPrompt.value = event
  })
}

export function closeAppInstallModal() {
  appInstallModalOpen.value = false
}

/** Android 直接跳转 APK，比 <a download> + HEAD 预检更可靠 */
export function triggerApkDownload(url = resolveAndroidApkUrl()) {
  window.location.assign(url)
}

async function tryPwaInstall() {
  const prompt = deferredInstallPrompt.value
  if (!prompt) return false
  await prompt.prompt()
  await prompt.userChoice
  deferredInstallPrompt.value = null
  return true
}

async function downloadAndroidApp() {
  // 不做 HEAD 预检：PWA Service Worker 可能返回 HTML，导致误判并弹出「添加到主屏幕」提示
  triggerApkDownload()
}

export async function handleAppDownload(t) {
  if (isStandaloneApp()) return

  const platform = detectPlatform()
  if (platform === 'android') {
    await downloadAndroidApp()
    return
  }
  if (platform === 'ios') {
    appInstallModalMode.value = 'ios'
    appInstallModalOpen.value = true
    return
  }
  appInstallModalMode.value = 'desktop'
  appInstallModalOpen.value = true
}

export function downloadAndroidFromModal() {
  closeAppInstallModal()
  triggerApkDownload()
}
