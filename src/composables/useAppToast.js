import { ref } from 'vue'

export const appToastOpen = ref(false)
export const appToastType = ref('info')
export const appToastTitle = ref('')
export const appToastMessage = ref('')

let hideTimer = null
let remaining = 3000
let startedAt = 0

function clearTimer() {
  if (hideTimer) {
    clearTimeout(hideTimer)
    hideTimer = null
  }
}

function startTimer() {
  clearTimer()
  startedAt = Date.now()
  hideTimer = setTimeout(closeAppToast, remaining)
}

export function showAppToast({ type = 'info', title = '', message = '', duration = 3000 } = {}) {
  const tone = type === 'success' || type === 'error' ? type : 'info'
  appToastType.value = tone
  appToastTitle.value = String(title || '').trim()
  appToastMessage.value = String(message || '').trim()
  remaining = Math.max(1200, Number(duration) || 3000)
  appToastOpen.value = true
  startTimer()
}

export function pauseAppToastTimer() {
  if (!hideTimer) return
  remaining = Math.max(400, remaining - (Date.now() - startedAt))
  clearTimer()
}

export function resumeAppToastTimer() {
  if (!appToastOpen.value || hideTimer) return
  startTimer()
}

export function closeAppToast() {
  clearTimer()
  appToastOpen.value = false
}
