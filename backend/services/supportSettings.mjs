import { queryOne, execute } from '../db.mjs'

const SETTING_KEY = 'support'

export const DEFAULT_SUPPORT_CONFIG = {
  enabled: true,
  telegram: 'pgbaxi_support',
  onlineChatEnabled: true,
}

/** 将 @用户名 / 链接 转为可打开的 Telegram URL */
export function normalizeTelegramUrl(raw) {
  let s = String(raw || '').trim()
  if (!s) return ''
  if (/^https?:\/\//i.test(s)) return s
  if (/^t\.me\//i.test(s)) return `https://${s}`
  if (s.startsWith('@')) s = s.slice(1)
  s = s.replace(/^https?:\/\/(www\.)?t\.me\//i, '').replace(/^@/, '')
  if (!s) return ''
  return `https://t.me/${s}`
}

// 规范化配置
function normalizeConfig(raw) {
  const base = { ...DEFAULT_SUPPORT_CONFIG }
  if (!raw || typeof raw !== 'object') return base
  return {
    enabled: raw.enabled === undefined ? base.enabled : Boolean(raw.enabled),
    telegram: String(raw.telegram || base.telegram).trim() || base.telegram,
    onlineChatEnabled: raw.onlineChatEnabled === undefined
      ? base.onlineChatEnabled
      : Boolean(raw.onlineChatEnabled),
  }
}

// 获取支持配置
export async function getSupportConfig() {
  const row = await queryOne('SELECT setting_value FROM site_settings WHERE setting_key = ?', [SETTING_KEY])
  let raw = row?.setting_value
  if (typeof raw === 'string') {
    try { raw = JSON.parse(raw) } catch { raw = null }
  }
  return normalizeConfig(raw)
}

// 保存支持配置
export async function saveSupportConfig(config) {
  const normalized = normalizeConfig(config)
  const existing = await queryOne('SELECT setting_key FROM site_settings WHERE setting_key = ?', [SETTING_KEY])
  const json = JSON.stringify(normalized)
  if (existing) {
    await execute('UPDATE site_settings SET setting_value = ? WHERE setting_key = ?', [json, SETTING_KEY])
  } else {
    await execute('INSERT INTO site_settings (setting_key, setting_value) VALUES (?, ?)', [SETTING_KEY, json])
  }
  return normalized
}

// 确保支持配置
export async function ensureSupportSettings() {
  const row = await queryOne('SELECT setting_key FROM site_settings WHERE setting_key = ?', [SETTING_KEY])
  if (!row) await saveSupportConfig(DEFAULT_SUPPORT_CONFIG)
}

// 转换为公共支持配置
export function toPublicSupportConfig(config) {
  const url = normalizeTelegramUrl(config.telegram)
  const online = Boolean(config.onlineChatEnabled)
  const tgOk = Boolean(config.enabled) && !!url
  return {
    enabled: tgOk || online,
    telegram: config.telegram,
    telegramUrl: url,
    telegramEnabled: tgOk,
    onlineChatEnabled: online,
  }
}

// 转换为管理员支持配置
export function toAdminSupportConfig(config) {
  return {
    enabled: Boolean(config.enabled),
    telegram: config.telegram,
    telegramUrl: normalizeTelegramUrl(config.telegram),
    onlineChatEnabled: Boolean(config.onlineChatEnabled),
  }
}
