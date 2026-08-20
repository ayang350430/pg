import axios from 'axios'
import { getApiBase } from '@/utils/apiBase'

const CLIENT_KEY = 'pg_client_id'
const USE_MOCK = import.meta.env.VITE_USE_MOCK !== 'false'
const HEARTBEAT_MS = 8000

let timer = null
let lastPayload = null
let getRouteInfoFn = null

export function getClientId() {
  let id = localStorage.getItem(CLIENT_KEY)
  if (!id) {
    id = `c_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`
    localStorage.setItem(CLIENT_KEY, id)
  }
  return id
}

async function sendPing(payload) {
  if (USE_MOCK) return
  lastPayload = payload
  try {
    const token = localStorage.getItem('pg_token')
    await axios.post(`${getApiBase()}/presence/ping`, payload, {
      timeout: 8000,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    })
  } catch { /* ignore */ }
}

export function pingPresence({ page, path, action = '浏览' }) {
  return sendPing({
    clientId: getClientId(),
    page: page || 'Guest',
    path: path || '/',
    action,
  })
}

export function pingPresenceNow() {
  if (!getRouteInfoFn) return
  const info = getRouteInfoFn()
  if (info) pingPresence(info)
}

export function startPresenceHeartbeat(getRouteInfo) {
  stopPresenceHeartbeat()
  getRouteInfoFn = getRouteInfo

  const tick = () => {
    const info = typeof getRouteInfo === 'function' ? getRouteInfo() : getRouteInfo
    if (info) pingPresence(info)
  }

  tick()
  timer = setInterval(tick, HEARTBEAT_MS)

  window.addEventListener('focus', tick)
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') tick()
  })
}

export function stopPresenceHeartbeat() {
  if (timer) {
    clearInterval(timer)
    timer = null
  }
}

export function leavePresence() {
  if (USE_MOCK) return
  const clientId = getClientId()
  try {
    navigator.sendBeacon?.(
      `${getApiBase()}/presence/leave`,
      new Blob([JSON.stringify({ clientId })], { type: 'application/json' }),
    )
  } catch { /* ignore */ }
}
