import { queryOne, execute } from '../db.mjs'
import { config } from '../config.mjs'

const SETTING_KEY = 'merchant_api'

function merchantTokenExpiresAt(token) {
  try {
    const part = String(token || '').split('.')[1]
    if (!part) return 0
    const json = JSON.parse(Buffer.from(part.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8'))
    const exp = Number(json?.exp)
    return Number.isFinite(exp) && exp > 0 ? exp * 1000 : 0
  } catch {
    return 0
  }
}

function stripBearer(token) {
  return String(token || '').replace(/^bearer\s+/i, '').trim()
}

function maskToken(token) {
  const t = stripBearer(token)
  if (!t) return ''
  if (t.length <= 18) return '••••••••'
  return `${t.slice(0, 12)}…${t.slice(-8)}`
}

function normalizeSettings(raw) {
  return {
    token: stripBearer(raw?.token || ''),
    proxy: String(raw?.proxy || '').trim(),
  }
}

export function applyMerchantApiSettings(settings) {
  const normalized = normalizeSettings(settings)
  if (normalized.token) config.merchantApi.token = normalized.token
  // 允许清空代理：东京服务器必须直连，不能卡在 127.0.0.1:7897
  config.merchantApi.proxy = normalized.proxy
  return normalized
}

export async function getMerchantApiSettings() {
  const row = await queryOne('SELECT setting_value FROM site_settings WHERE setting_key = ?', [SETTING_KEY])
  let raw = row?.setting_value
  if (typeof raw === 'string') {
    try {
      raw = JSON.parse(raw)
    } catch {
      raw = null
    }
  }
  const fromDb = normalizeSettings(raw)
  if (fromDb.token) return fromDb
  return normalizeSettings({
    token: config.merchantApi.token,
    proxy: config.merchantApi.proxy,
  })
}

export function toAdminMerchantApiSettings(settings) {
  const normalized = normalizeSettings(settings)
  const expAt = merchantTokenExpiresAt(normalized.token)
  const autoLoginConfigured = Boolean(
    String(config.merchantApi?.loginAccount || '').trim()
    && String(config.merchantApi?.loginPassword || '').trim()
    && String(config.merchantApi?.loginSign || '').trim(),
  )
  return {
    configured: Boolean(normalized.token),
    maskedToken: maskToken(normalized.token),
    proxy: normalized.proxy,
    autoLoginConfigured,
    tokenExpiresAt: expAt || null,
  }
}

export async function saveMerchantApiSettings(data = {}) {
  const current = await getMerchantApiSettings()
  const next = {
    token: data.token !== undefined && String(data.token).trim() !== ''
      ? stripBearer(data.token)
      : current.token,
    proxy: data.proxy !== undefined ? String(data.proxy || '').trim() : current.proxy,
  }
  const payload = JSON.stringify(next)
  const existing = await queryOne('SELECT setting_key FROM site_settings WHERE setting_key = ?', [SETTING_KEY])
  if (existing) {
    await execute('UPDATE site_settings SET setting_value = ? WHERE setting_key = ?', [payload, SETTING_KEY])
  } else {
    await execute('INSERT INTO site_settings (setting_key, setting_value) VALUES (?, ?)', [SETTING_KEY, payload])
  }
  applyMerchantApiSettings(next)
  return toAdminMerchantApiSettings(next)
}

export async function hydrateMerchantApiSettings() {
  try {
    const settings = await getMerchantApiSettings()
    applyMerchantApiSettings(settings)
  } catch {
    /* DB 未就绪时沿用 .env */
  }
}

export async function ensureMerchantApiSettings() {
  const row = await queryOne('SELECT setting_key FROM site_settings WHERE setting_key = ?', [SETTING_KEY])
  if (!row && config.merchantApi.token) {
    await saveMerchantApiSettings({
      token: config.merchantApi.token,
      proxy: config.merchantApi.proxy,
    })
    return
  }
  await hydrateMerchantApiSettings()
  try {
    const { ensureMerchantToken } = await import('./merchantAuth.mjs')
    await ensureMerchantToken()
  } catch {
    /* 自动登录失败时沿用现有 Token */
  }
}
