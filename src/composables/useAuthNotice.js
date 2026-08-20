import { ref } from 'vue'

export const authNotice = ref('')

export function showAuthNotice(message) {
  if (!message) return
  authNotice.value = message
}

export function clearAuthNotice() {
  authNotice.value = ''
}
