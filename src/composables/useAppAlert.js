import { ref } from 'vue'

export const appAlertOpen = ref(false)
export const appAlertTitle = ref('')
export const appAlertMessage = ref('')
export const appAlertConfirmText = ref('')

export function showAppAlert({ title = '', message = '', confirmText = '' } = {}) {
  appAlertTitle.value = title
  appAlertMessage.value = message
  appAlertConfirmText.value = confirmText
  appAlertOpen.value = true
}

export function closeAppAlert() {
  appAlertOpen.value = false
  appAlertTitle.value = ''
  appAlertMessage.value = ''
  appAlertConfirmText.value = ''
}
