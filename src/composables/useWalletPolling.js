import { useAuthStore, useWalletStore } from '@/stores'

// 大陆→香港链路不稳时，高频轮询会把进游戏请求挤掉
const POLL_MS = 20000
const POLL_MS_IN_GAME = 30000

let timer = null

async function pollOnce() {
  if (document.visibilityState !== 'visible') return
  const auth = useAuthStore()
  const wallet = useWalletStore()
  if (!auth.isLoggedIn) return
  try {
    await wallet.fetchBalance(false)
  } catch {
    /* 401 等由全局拦截器处理 */
  }
}

function scheduleInterval() {
  if (timer) clearInterval(timer)
  const wallet = useWalletStore()
  const ms = wallet.inGameSession ? POLL_MS_IN_GAME : POLL_MS
  timer = setInterval(pollOnce, ms)
}

export function startWalletPolling() {
  stopWalletPolling()
  pollOnce()
  scheduleInterval()
}

export function stopWalletPolling() {
  if (timer) {
    clearInterval(timer)
    timer = null
  }
}

export function restartWalletPolling() {
  if (!timer) return
  scheduleInterval()
}
