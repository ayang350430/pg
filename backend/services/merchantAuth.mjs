import { config } from '../config.mjs'
import { saveMerchantApiSettings } from './merchantSettings.mjs'

let refreshPromise = null

function jwtPayload(token) {
  try {
    const part = String(token || '').split('.')[1]
    if (!part) return null
    const json = Buffer.from(part.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8')
    return JSON.parse(json)
  } catch {
    return null
  }
}

export function merchantTokenExpiresAt(token = config.merchantApi?.token) {
  const exp = Number(jwtPayload(token)?.exp)
  return Number.isFinite(exp) && exp > 0 ? exp * 1000 : 0
}

export function isMerchantTokenExpiringSoon(token = config.merchantApi?.token, skewMs = 5 * 60 * 1000) {
  const expAt = merchantTokenExpiresAt(token)
  if (!expAt) return false
  return expAt - Date.now() <= skewMs
}

export function isMerchantAuthFailure(res) {
  if (!res) return false
  if (res.status === 401) return true
  const json = res.json
  if (!json || typeof json !== 'object') return false
  const code = Number(json.code)
  if (code === 401) return true
  const msg = String(json.msg || json.message || json.error || '').toLowerCase()
  return /登录认证|认证失败|invalid token|token expired|unauthorized|authentication failed/.test(msg)
}

function loginCredentialsConfigured() {
  const account = String(config.merchantApi?.loginAccount || '').trim()
  const password = String(config.merchantApi?.loginPassword || '').trim()
  const sign = String(config.merchantApi?.loginSign || '').trim()
  return Boolean(account && password && sign)
}

async function postLogin(body) {
  const base = String(config.merchantApi?.baseUrl || 'https://api.xinghui.bet').replace(/\/$/, '')
  const url = `${base}/merchant/passport/login_v2`
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 15000)
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        Accept: 'application/json, text/plain, */*',
        'Content-Type': 'application/json',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    })
    const text = await res.text()
    let json = null
    try {
      json = text ? JSON.parse(text) : null
    } catch {
      json = null
    }
    return { status: res.status, text, json }
  } finally {
    clearTimeout(timer)
  }
}

/** 使用配置的商户账号登录星汇后台，获取新的 Bearer Token */
export async function loginMerchantAccount() {
  if (!loginCredentialsConfigured()) {
    return { ok: false, message: '未配置星汇自动登录账号，请在 .env 设置 MERCHANT_LOGIN_ACCOUNT / PASSWORD / SIGN' }
  }

  const res = await postLogin({
    account: config.merchantApi.loginAccount.trim(),
    password: config.merchantApi.loginPassword,
    sign: config.merchantApi.loginSign.trim(),
  })

  const json = res.json
  if (!json || Number(json.code) !== 1) {
    const msg = json?.msg || json?.message || res.text?.slice(0, 200) || `登录失败 HTTP ${res.status}`
    return { ok: false, message: msg }
  }

  const token = String(json.data?.access_token || json.data?.token || '').trim()
  if (!token) return { ok: false, message: '登录成功但未返回 access_token' }

  return {
    ok: true,
    token,
    expiresIn: Number(json.data?.expires_in) || 86400,
    tokenType: json.data?.token_type || 'bearer',
  }
}

/** 登录并持久化 Token（DB + 内存），并发安全 */
export async function refreshMerchantToken({ force = false } = {}) {
  if (!force && !loginCredentialsConfigured()) {
    return { ok: false, message: '未配置星汇自动登录账号' }
  }
  if (refreshPromise) return refreshPromise

  refreshPromise = (async () => {
    const login = await loginMerchantAccount()
    if (!login.ok) return login
    await saveMerchantApiSettings({ token: login.token })
    console.info('[merchant-auth] token refreshed, expires in ~%ss', login.expiresIn)
    return { ok: true, token: login.token, expiresIn: login.expiresIn, refreshed: true }
  })()

  try {
    return await refreshPromise
  } finally {
    refreshPromise = null
  }
}

/** 启动或请求前：无 Token / 将过期时自动登录 */
export async function ensureMerchantToken({ proactive = true } = {}) {
  const current = String(config.merchantApi?.token || '').trim()
  if (!current && loginCredentialsConfigured()) {
    return refreshMerchantToken({ force: true })
  }
  if (proactive && current && isMerchantTokenExpiringSoon(current) && loginCredentialsConfigured()) {
    return refreshMerchantToken({ force: true })
  }
  return { ok: Boolean(current), token: current }
}
