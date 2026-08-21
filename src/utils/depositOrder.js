const KEY = 'pg_pending_deposit'

export function rememberDepositOrder(orderId) {
  const id = String(orderId || '').trim()
  if (!id) return
  sessionStorage.setItem(KEY, JSON.stringify({ orderId: id, at: Date.now() }))
}

export function peekDepositOrder() {
  try {
    const raw = sessionStorage.getItem(KEY)
    if (!raw) return ''
    const data = JSON.parse(raw)
    const id = String(data?.orderId || '').trim()
    const at = Number(data?.at || 0)
    if (!id || Date.now() - at > 2 * 60 * 60 * 1000) {
      sessionStorage.removeItem(KEY)
      return ''
    }
    return id
  } catch {
    return ''
  }
}

export function clearDepositOrder() {
  sessionStorage.removeItem(KEY)
}
