import axios from 'axios'
import { mockRequest } from './mock'
import { isUserAuthRequest, shouldForceUserLogout, forceUserLogout, userLogoutReason } from '@/utils/sessionGuard'
import { getApiBase } from '@/utils/apiBase'
import { buildRegisterInviteLink, getPublicSiteOrigin, isLocalInviteLink } from '@/utils/publicSiteUrl'

const USE_MOCK = import.meta.env.VITE_USE_MOCK !== 'false'

const http = axios.create({
  timeout: 15000,
  headers: { 'Content-Type': 'application/json' },
})

http.interceptors.request.use((config) => {
  config.baseURL = getApiBase()
  const token = localStorage.getItem('pg_token')
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

http.interceptors.response.use(
  (response) => {
    const url = String(response.config?.url || '')
    if (url.includes('/referral/link') && isLocalInviteLink(response.data?.data?.link)) {
      const code = decodeURIComponent(String(response.data.data.link).match(/[?&]code=([^&]+)/)?.[1] || '')
      if (code) response.data.data.link = buildRegisterInviteLink(code)
    }
    if (url.includes('/site/config') && isLocalInviteLink(response.data?.data?.publicSiteUrl)) {
      response.data.data.publicSiteUrl = getPublicSiteOrigin() || 'https://pginssollweb.cc'
    }
    return response
  },
  async (error) => {
    const status = error.response?.status
    const message = error.response?.data?.message || ''
    const url = error.config?.url || ''
    if (!isUserAuthRequest(url) && shouldForceUserLogout(status, message)) {
      await forceUserLogout({ reason: userLogoutReason(status, message) })
    }
    return Promise.reject(error)
  },
)

async function request(method, url, data, options = {}) {
  const path = url.startsWith('/') ? url : `/${url}`
  if (USE_MOCK) {
    const res = await mockRequest(method, path, data)
    if (!res.ok) throw new Error(res.message || 'Request failed')
    return res
  }
  try {
    const response = await http({
      method,
      url: path,
      data,
      params: method === 'GET' ? data : undefined,
      timeout: options.timeout,
    })
    if (response.data?.ok === false) throw new Error(response.data.message || 'Request failed')
    return response.data
  } catch (error) {
    let message = error.response?.data?.message || error.message || 'Request failed'
    const status = error.response?.status
    if (/timeout.*exceeded|ECONNABORTED/i.test(String(message))) {
      message = '网络较慢或超时，请稍后重试'
    }
    const err = new Error(message)
    err.status = status
    err.code = error.code
    err.isNetwork = !status || error.code === 'ECONNABORTED' || error.code === 'ERR_NETWORK'
    throw err
  }
}

function newUniqueId(prefix) {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return `${prefix}:${crypto.randomUUID()}`
  }
  return `${prefix}:${Date.now()}:${Math.random().toString(36).slice(2, 10)}`
}

export const api = {
  login: (username, password) => request('POST', '/auth/login', { username, password }),
  register: (payload) => request('POST', '/auth/register', payload),
  getProfile: () => request('GET', '/user/profile'),
  getAvatarPresets: () => request('GET', '/user/avatar-presets'),
  updateAvatar: (payload) => request('POST', '/user/avatar', payload),
  updateContact: (payload) => request('POST', '/user/contact', payload),
  getProviders: () => request('GET', '/providers/list'),
  getGameCategories: () => request('GET', '/games/categories'),
  getGames: (params) => request('GET', '/games/list', params),
  // 进游戏：后端要连续调星汇转入+登录，常超过默认 15s
  launchGame: (gameId, uniqueId) => request('POST', '/games/launch', {
    gameId,
    uniqueId: uniqueId || newUniqueId('ln'),
  }, { timeout: 90000 }),
  exitGame: (gameId, apiCode, options = {}) => request('POST', '/games/exit', {
    gameId,
    apiCode,
    uniqueId: options.uniqueId || newUniqueId('ex'),
    ...(options.quick ? { quick: true } : {}),
  }, { timeout: 45000 }),
  getBalance: (sync = true, recoverPg = false) => request('GET', '/wallet/balance', {
    ...(sync ? { sync: 1 } : { sync: 0 }),
    ...(recoverPg ? { recoverPg: 1 } : {}),
  }, { timeout: sync || recoverPg ? 45000 : 15000 }),
  getGameLines: () => request('GET', '/game-lines'),
  setGameCurrency: (currency) => request('PUT', '/user/game-currency', { currency }),
  transferWallet: (direction, amount, uniqueId) => request('POST', '/wallet/transfer', {
    direction,
    amount,
    uniqueId: uniqueId || newUniqueId('transfer'),
  }, { timeout: direction === 'recoverAll' ? 90000 : 30000 }),
  getRechargeOptions: () => request('GET', '/wallet/recharge-options'),
  deposit: (amount, gift, options = {}) => request('POST', '/wallet/deposit', { amount, gift, ...options }),
  getDepositStatus: (orderId) => request('GET', `/wallet/deposit/${orderId}/status`),
  getPaymentInfo: () => request('GET', '/payment/info'),
  withdraw: (amount, usdtAddress, uniqueId) => request('POST', '/wallet/withdraw', {
    amount,
    usdtAddress,
    uniqueId: uniqueId || newUniqueId('withdraw'),
  }),
  getWithdrawStatus: (orderId) => request('GET', `/wallet/withdraw/${orderId}/status`),
  bindUsdt: (usdtAddress) => request('POST', '/wallet/bind-usdt', { usdtAddress }),
  getHistory: () => request('GET', '/wallet/history'),
  getRebates: () => request('GET', '/wallet/rebates'),
  getBets: (params) => request('GET', '/wallet/bets', params),
  bindPix: (payload) => request('POST', '/wallet/bind-pix', payload),
  getActivities: (locale) => request('GET', '/activities/list', locale ? { locale } : undefined),
  getActivity: (id) => request('GET', `/activities/${id}`),
  getCms: (type) => request('GET', `/cms/${type}`),
  getVipList: () => request('GET', '/vip/list'),
  getVipInfo: () => request('GET', '/vip/info'),
  getReferralLink: () => request('GET', '/referral/link'),
  getReferralTeam: () => request('GET', '/referral/team'),
  getPartnershipConfig: () => request('GET', '/partnership/config'),
  getNotices: () => request('GET', '/notices/list'),
  getBanners: () => request('GET', '/banners/list'),
  getBigWins: () => request('GET', '/home/big-wins'),
  getHomeAnnouncement: (locale) => request('GET', '/home/announcement', locale ? { locale } : undefined),
  getLocaleConfig: () => request('GET', '/locales/config', { _: Date.now() }),
  getSupportConfig: () => request('GET', '/support/config'),
  supportChat: {
    current: () => request('GET', '/support/chat/session'),
    open: () => request('POST', '/support/chat/session'),
    messages: (id, params) => request('GET', `/support/chat/session/${id}/messages`, params),
    send: (id, content) => request('POST', `/support/chat/session/${id}/messages`, { content }),
  },
  health: () => request('GET', '/health'),
}

export default api
