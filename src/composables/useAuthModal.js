import { ref } from 'vue'

export const loginModalOpen = ref(false)
export const loginModalTab = ref('login')
export const loginModalHint = ref('')
export const loginModalInviteCode = ref('')

export function openLogin(tab = 'login', hint = '', inviteCode = '') {
  loginModalTab.value = tab
  loginModalHint.value = hint || ''
  loginModalInviteCode.value = String(inviteCode || '').trim()
  loginModalOpen.value = true
}

export function closeLogin() {
  loginModalOpen.value = false
  loginModalHint.value = ''
  loginModalInviteCode.value = ''
}

export function requireAuth(isLoggedIn, callback) {
  if (isLoggedIn) return callback()
  openLogin('login')
  return false
}
