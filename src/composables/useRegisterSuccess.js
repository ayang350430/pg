import { ref } from 'vue'

const open = ref(false)

export function showRegisterSuccess() {
  open.value = true
}

export function closeRegisterSuccess() {
  open.value = false
}

export function useRegisterSuccess() {
  return { open, showRegisterSuccess, closeRegisterSuccess }
}
