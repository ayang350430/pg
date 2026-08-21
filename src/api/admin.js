import axios from 'axios'
import {
  shouldForceAdminLogout,
  forceAdminLogout,
  adminLogoutReason,
} from '@/utils/sessionGuard'
import { getApiBase } from '@/utils/apiBase'

const TOKEN_KEY = 'pg_admin_token'
const RTP_TIMEOUT_MS = 120000

const http = axios.create({
  timeout: 15000,
  headers: { 'Content-Type': 'application/json' },
})

http.interceptors.request.use((config) => {
  config.baseURL = `${getApiBase()}/admin`
  const token = localStorage.getItem(TOKEN_KEY)
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

http.interceptors.response.use(
  (response) => response,
  async (error) => {
    const status = error.response?.status
    const message = error.response?.data?.message || ''
    const url = error.config?.url || ''
    if (shouldForceAdminLogout(status, url)) {
      await forceAdminLogout({ reason: adminLogoutReason(message) })
    }
    return Promise.reject(error)
  },
)

async function req(method, url, data, config = {}) {
  try {
    const res = await http({ method, url, data, ...config })
    if (res.data?.ok === false) throw new Error(res.data.message || '请求失败')
    return res.data
  } catch (err) {
    if (err.response) {
      const body = err.response.data
      if (body && typeof body === 'object' && body.message) {
        throw new Error(body.message)
      }
      if (err.response.status === 500) {
        throw new Error('服务器内部错误，请重启 backend 窗口后重试')
      }
      throw new Error(err.message || '请求失败')
    }
    if (err.message && err.message !== 'Network Error') {
      throw err
    }
    throw new Error('无法连接后端，请确认 backend 已启动 (端口 8080)')
  }
}

export const adminApi = {
  login: (username, password) => req('POST', '/auth/login', { username, password }),
  logout: () => req('POST', '/auth/logout'),
  me: () => req('GET', '/auth/me'),

  banners: {
    list: () => req('GET', '/banners'),
    upload: (dataUrl) => req('POST', '/banners/upload', { dataUrl }),
    create: (body) => req('POST', '/banners', body),
    update: (id, body) => req('PUT', `/banners/${id}`, body),
    remove: (id) => req('DELETE', `/banners/${id}`),
  },
  homeAnnouncement: {
    get: () => req('GET', '/banners/home-announcement'),
    save: (body) => req('PUT', '/banners/home-announcement', body),
  },
  cashback: {
    get: () => req('GET', '/cashback'),
    save: (body) => req('PUT', '/cashback', body),
    updateGift: (id, body) => req('PUT', `/cashback/gifts/${id}`, body),
    createGift: (body) => req('POST', '/cashback/gifts', body),
    removeGift: (id) => req('DELETE', `/cashback/gifts/${id}`),
  },
  firstDeposit: {
    get: () => req('GET', '/first-deposit'),
    save: (body) => req('PUT', '/first-deposit', body),
  },
  vip: {
    list: () => req('GET', '/vip-levels'),
    create: (body) => req('POST', '/vip-levels', body),
    update: (level, body) => req('PUT', `/vip-levels/${level}`, body),
    remove: (level) => req('DELETE', `/vip-levels/${level}`),
  },
  activities: {
    list: () => req('GET', '/activities'),
    upload: (dataUrl) => req('POST', '/activities/upload', { dataUrl }),
    create: (body) => req('POST', '/activities', body),
    update: (id, body) => req('PUT', `/activities/${id}`, body),
    remove: (id) => req('DELETE', `/activities/${id}`),
  },
  deposits: {
    list: (params) => req('GET', '/deposits', null, { params }),
    userHistory: (userId) => req('GET', `/deposits/users/${userId}`),
    confirm: (id, txHash) => req('POST', `/deposits/${id}/confirm`, { txHash }),
    reject: (id, reason) => req('POST', `/deposits/${id}/reject`, { reason }),
  },
  withdrawals: {
    list: (params) => req('GET', '/withdrawals', null, { params }),
    userHistory: (userId) => req('GET', `/withdrawals/users/${userId}`),
    approve: (id, txHash) => req('POST', `/withdrawals/${id}/approve`, { txHash }),
    reject: (id, reason) => req('POST', `/withdrawals/${id}/reject`, { reason }),
  },
  locales: {
    get: () => req('GET', '/locales'),
    save: (body) => req('PUT', '/locales', body),
  },
  displayCurrency: {
    get: () => req('GET', '/display-currency'),
    save: (body) => req('PUT', '/display-currency', body),
  },
  users: {
    list: (params) => req('GET', '/users', null, { params }),
    ban: (id, banned) => req('POST', `/users/${id}/ban`, { banned }),
    adjustBalance: (id, body) => req('POST', `/users/${id}/balance`, body),
    rtpPanel: (id, memberKey) => req('GET', `/users/${id}/rtp`, null, { params: memberKey ? { memberKey } : undefined, timeout: RTP_TIMEOUT_MS }),
    rtpGet: (id, apiCode, memberKey) => req('GET', `/users/${id}/rtp/${apiCode}`, null, { params: memberKey ? { memberKey } : undefined, timeout: RTP_TIMEOUT_MS }),
    rtpSave: (id, apiCode, rtp, memberKey) => req('PATCH', `/users/${id}/rtp/${apiCode}`, { rtp, memberKey: memberKey || undefined }, { timeout: RTP_TIMEOUT_MS }),
    rtpBatchSave: (body) => req('POST', '/users/rtp/batch', body, { timeout: 30000 }),
    rtpBatchJob: (jobId) => req('GET', `/users/rtp/batch/${jobId}`, null, { timeout: 15000 }),
    merchantMemberLookup: (id) => req('GET', `/users/${id}/merchant-member`, null, { timeout: RTP_TIMEOUT_MS }),
    merchantMembers: (params) => req('GET', '/users/merchant/list', null, { params }),
    platformTokenGet: () => req('GET', '/users/platform-token'),
    platformTokenSave: (body) => req('PUT', '/users/platform-token', body),
    platformTokenRefresh: () => req('POST', '/users/platform-token/refresh', {}, { timeout: 30000 }),
  },
  support: {
    get: () => req('GET', '/support'),
    save: (body) => req('PUT', '/support', body),
  },
  supportChat: {
    sessions: (params) => req('GET', '/support-chat/sessions', null, { params }),
    session: (id) => req('GET', `/support-chat/sessions/${id}`),
    messages: (id, params) => req('GET', `/support-chat/sessions/${id}/messages`, null, { params }),
    send: (id, content) => req('POST', `/support-chat/sessions/${id}/messages`, { content }),
    close: (id) => req('POST', `/support-chat/sessions/${id}/close`),
    snapshot: (id) => req('GET', `/support-chat/sessions/${id}/snapshot`),
  },
  logs: {
    list: (params) => req('GET', '/logs', null, { params }),
    clear: () => req('POST', '/logs/clear'),
  },
  payment: {
    get: () => req('GET', '/payment'),
    save: (body) => req('PUT', '/payment', body),
    uploadQrcode: (kind, dataUrl) => req('POST', '/payment/upload-qrcode', { kind, dataUrl }),
    generateRsaKeys: (force = true) => req('POST', '/payment/rsa-keys', { force }),
    testRsaSign: () => req('POST', '/payment/rsa-test'),
  },
  gameCurrency: {
    get: () => req('GET', '/game-currency'),
    save: (body) => req('PUT', '/game-currency', body),
    syncRates: (force = true) => req('POST', '/game-currency/sync-rates', { force }),
  },
  permissions: {
    modules: () => req('GET', '/permissions/modules'),
    staff: () => req('GET', '/permissions/staff'),
    createStaff: (body) => req('POST', '/permissions/staff', body),
    updateStaff: (id, body) => req('PUT', `/permissions/staff/${id}`, body),
    updatePermissions: (id, permissions) => req('PUT', `/permissions/staff/${id}/permissions`, { permissions }),
    removeStaff: (id) => req('DELETE', `/permissions/staff/${id}`),
  },
  dashboard: {
    get: (params) => req('GET', '/dashboard', null, { params }),
  },
  team: {
    get: (params) => req('GET', '/team', null, { params }),
    search: (q, params = {}) => req('GET', '/team/search', null, { params: { q, ...params } }),
    deposits: (params) => req('GET', '/team/deposits', null, { params }),
    settings: {
      get: () => req('GET', '/team/settings'),
      save: (body) => req('PUT', '/team/settings', body),
      reset: () => req('POST', '/team/settings/reset'),
    },
    settlements: {
      preview: (params) => req('GET', '/team/settlements/preview', null, { params }),
      pay: (body) => req('POST', '/team/settlements/pay', body),
      payAll: (body) => req('POST', '/team/settlements/pay-all', body),
    },
  },
}

export { TOKEN_KEY }
