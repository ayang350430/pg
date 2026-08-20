import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import api from '@/api'
import { pingPresenceNow } from '@/composables/usePresence'
import { useGameCurrencyStore } from './gameCurrency.js'

export const useAuthStore = defineStore('auth', () => {
  const token = ref(localStorage.getItem('pg_token') || '')
  const user = ref(null)

  const isLoggedIn = computed(() => !!token.value)

  function setSession(newToken, newUser) {
    token.value = newToken
    user.value = newUser
    lastSessionOkAt = Date.now()
    localStorage.setItem('pg_token', newToken)
    if (newUser) localStorage.setItem('pg_user', JSON.stringify(newUser))
  }

  function loadFromStorage() {
    const saved = localStorage.getItem('pg_user')
    if (saved) user.value = JSON.parse(saved)
  }

  async function login(username, password) {
    const res = await api.login(username, password)
    setSession(res.token, res.user)
    pingPresenceNow()
    return res
  }

  async function register(payload) {
    const res = await api.register(payload)
    setSession(res.token, res.user)
    pingPresenceNow()
    return res
  }

  let lastSessionOkAt = 0

  function logout() {
    token.value = ''
    user.value = null
    lastSessionOkAt = 0
    localStorage.removeItem('pg_token')
    localStorage.removeItem('pg_user')
  }

  async function fetchProfile() {
    const res = await api.getProfile()
    user.value = res.data
    localStorage.setItem('pg_user', JSON.stringify(res.data))
    return res.data
  }

  async function updateAvatar(payload) {
    const res = await api.updateAvatar(payload)
    user.value = res.data
    localStorage.setItem('pg_user', JSON.stringify(res.data))
    return res.data
  }

  async function ensureSession({ soft = false } = {}) {
    if (!token.value) {
      const err = new Error('未登录')
      err.status = 401
      throw err
    }
    if (!user.value) loadFromStorage()
    // 跨境链路不稳时，短时间内避免每次切页都打 profile
    if (user.value && Date.now() - lastSessionOkAt < 60_000) {
      return user.value
    }
    // soft：本地已有用户信息则立刻放行，后台静默刷新，避免点进游戏卡在大厅
    if (soft && user.value) {
      fetchProfile()
        .then(() => { lastSessionOkAt = Date.now() })
        .catch(() => {})
      return user.value
    }
    try {
      const profile = await fetchProfile()
      lastSessionOkAt = Date.now()
      return profile
    } catch (e) {
      // 网络超时/断线：保留本地登录态，不踢下线
      if (soft || e?.isNetwork || !e?.status) {
        if (user.value) return user.value
        loadFromStorage()
        if (user.value) return user.value
      }
      throw e
    }
  }

  loadFromStorage()

  return { token, user, isLoggedIn, login, register, logout, fetchProfile, updateAvatar, ensureSession, setSession }
})

export const useWalletStore = defineStore('wallet', () => {
  const balance = ref(0)
  const gameBalance = ref(0)
  const history = ref([])
  const rebates = ref([])
  const bets = ref([])
  const rechargeOptions = ref([])
  const loading = ref(false)
  const balanceNotice = ref('')
  const inPlayBalance = ref(0)
  const giftBalance = ref(0)
  const withdrawableBalance = ref(0)
  const inGameSession = ref(false)
  const balanceRefreshing = ref(false)

  let balanceFetchSeq = 0
  let balanceRefreshDepth = 0

  function startBalanceRefresh() {
    balanceRefreshDepth += 1
    balanceRefreshing.value = true
  }

  function stopBalanceRefresh() {
    balanceRefreshDepth = Math.max(0, balanceRefreshDepth - 1)
    if (balanceRefreshDepth === 0) balanceRefreshing.value = false
  }

  function syncUserBalance() {
    const auth = useAuthStore()
    if (!auth.user) return
    const unified = gameBalance.value
    auth.user.balance = unified
    auth.user.gameBalance = unified
    localStorage.setItem('pg_user', JSON.stringify(auth.user))
  }

  /** 统一写余额入口，带序号，避免轮询覆盖退出结算结果 */
  function applyBalanceSnapshot(data = {}, options = {}) {
    const bump = options.bumpSeq !== false
    if (bump) balanceFetchSeq += 1
    const gb = data.gameBalance != null ? Number(data.gameBalance) || 0 : null
    const bal = data.balance != null ? Number(data.balance) || 0 : null
    const unified = gb != null ? gb : bal
    if (unified != null) {
      balance.value = unified
      gameBalance.value = unified
    }
    if (data.inPlayBalance != null) inPlayBalance.value = Number(data.inPlayBalance) || 0
    if (data.giftBalance != null) giftBalance.value = Number(data.giftBalance) || 0
    if (data.withdrawableBalance != null) {
      withdrawableBalance.value = Number(data.withdrawableBalance)
    } else {
      withdrawableBalance.value = Math.max(0, gameBalance.value - giftBalance.value)
    }
    if (options.notice !== undefined) balanceNotice.value = options.notice || ''
    else if (data.notice) balanceNotice.value = data.notice
    try {
      useGameCurrencyStore().applySnapshot(data)
    } catch { /* pinia 未就绪 */ }
    syncUserBalance()
  }

  function clearBalanceNotice() {
    balanceNotice.value = ''
  }

  function setInGameSession(active) {
    inGameSession.value = !!active
  }

  async function fetchBalance(forceSync = false, options = {}) {
    const recoverPg = options.recoverPg === true
    const spin = options.spin === true || recoverPg
    if (spin) startBalanceRefresh()
    const seq = ++balanceFetchSeq
    try {
      const res = await api.getBalance(forceSync !== false, recoverPg)
      if (seq !== balanceFetchSeq) return res.data
      applyBalanceSnapshot(res.data, { bumpSeq: false, notice: res.data.notice || '' })
      return res.data
    } finally {
      if (spin) stopBalanceRefresh()
    }
  }

  async function fetchHistory() {
    const res = await api.getHistory()
    history.value = res.data
    return res.data
  }

  async function fetchRebates() {
    const res = await api.getRebates()
    rebates.value = (res.data || []).map((row) => ({
      ...row,
      money: Number(row.money) || 0,
    }))
    return rebates.value
  }

  async function fetchBets(params) {
    const res = await api.getBets(params)
    bets.value = (res.data || []).map((row) => ({
      ...row,
      betAmount: Number(row.betAmount) || 0,
      netAmount: Number(row.netAmount) || 0,
    }))
    return bets.value
  }

  async function fetchRechargeOptions() {
    const res = await api.getRechargeOptions()
    rechargeOptions.value = res.data
    return res.data
  }

  async function transfer(direction, amount) {
    loading.value = true
    try {
      const res = await api.transferWallet(direction, amount)
      applyBalanceSnapshot(res.data, { notice: res.data.notice || '' })
      syncUserBalance()
      return res.data
    } finally {
      loading.value = false
    }
  }

  async function deposit(amount, gift = 0, options = {}) {
    loading.value = true
    try {
      return await api.deposit(amount, gift, options)
    } finally {
      loading.value = false
    }
  }

  async function withdraw(amount, usdtAddress) {
    loading.value = true
    try {
      const res = await api.withdraw(amount, usdtAddress)
      if (res.data?.balance != null) balance.value = res.data.balance
      syncUserBalance()
      return res
    } finally {
      loading.value = false
    }
  }

  async function bindUsdt(usdtAddress) {
    return api.bindUsdt(usdtAddress)
  }

  async function bindPix(payload) {
    return api.bindPix(payload)
  }

  return {
    balance, gameBalance, giftBalance, withdrawableBalance, inPlayBalance, inGameSession, balanceNotice, balanceRefreshing, history, rebates, bets, rechargeOptions, loading,
    fetchBalance, applyBalanceSnapshot, clearBalanceNotice, setInGameSession, startBalanceRefresh, stopBalanceRefresh, fetchHistory, fetchRebates, fetchBets, fetchRechargeOptions,
    transfer, deposit, withdraw, bindPix, bindUsdt,
  }
})

export const useGameStore = defineStore('game', () => {
  const games = ref([])
  const banners = ref([])
  const notices = ref([])
  const activities = ref([])
  const currentGame = ref(null)

  async function fetchGames(params = {}) {
    const res = await api.getGames(params)
    games.value = res.data
    return res.data
  }

  async function fetchBanners() {
    const res = await api.getBanners()
    banners.value = res.data
    return res.data
  }

  async function fetchNotices() {
    const res = await api.getNotices()
    notices.value = res.data
    return res.data
  }

  async function fetchActivities(locale) {
    const res = await api.getActivities(locale)
    activities.value = res.data
    return res.data
  }

  async function launchGame(gameId, uniqueId) {
    const res = await api.launchGame(gameId, uniqueId)
    currentGame.value = res.data
    return res.data
  }

  return { games, banners, notices, activities, currentGame, fetchGames, fetchBanners, fetchNotices, fetchActivities, launchGame }
})
