import { queryOne, execute } from '../db.mjs'
import {
  emptyI18nMap,
  normalizeI18nInput,
  parseI18nJson,
  pickI18nText,
  primaryFromI18n,
  serializeI18n,
} from './i18nContent.mjs'

const SETTING_KEY = 'home_announcement'

export const DEFAULT_HOME_ANNOUNCEMENT = {
  enabled: true,
  link: '/events',
  textI18n: {
    'zh-CN': '专员: @ttylzs, 七月好运从6C开始! 🍀',
    'en-US': 'Welcome to PG Baxi! Good luck starts here.',
    'pt-BR': 'Bem-vindo ao PG Baxi! A sorte começa aqui.',
  },
  hotActivityI18n: {
    'zh-CN': '🔥热门活动',
    'en-US': 'Hot Events',
    'pt-BR': '🔥 Atividades',
  },
}

function normalizeConfig(raw) {
  const base = { ...DEFAULT_HOME_ANNOUNCEMENT }
  if (!raw || typeof raw !== 'object') {
    return {
      enabled: base.enabled,
      link: base.link,
      textI18n: normalizeI18nInput(base.textI18n),
      hotActivityI18n: normalizeI18nInput(base.hotActivityI18n),
    }
  }

  const textI18n = normalizeI18nInput(
    raw.textI18n ?? parseI18nJson(raw.text_i18n, raw.text || ''),
    primaryFromI18n(parseI18nJson(raw.text_i18n, raw.text || ''), raw.text || ''),
  )
  const hotActivityI18n = normalizeI18nInput(
    raw.hotActivityI18n ?? parseI18nJson(raw.hot_activity_i18n, raw.hotActivity || ''),
    primaryFromI18n(
      parseI18nJson(raw.hot_activity_i18n, raw.hotActivity || ''),
      raw.hotActivity || '',
    ),
  )

  return {
    enabled: raw.enabled === undefined ? base.enabled : Boolean(raw.enabled),
    link: String(raw.link || base.link).trim() || base.link,
    textI18n,
    hotActivityI18n,
  }
}

function mapStored(raw) {
  const config = normalizeConfig(raw)
  return {
    enabled: config.enabled,
    link: config.link,
    text: primaryFromI18n(config.textI18n),
    hotActivity: primaryFromI18n(config.hotActivityI18n),
    textI18n: config.textI18n,
    hotActivityI18n: config.hotActivityI18n,
  }
}

export async function getHomeAnnouncementConfig() {
  const row = await queryOne('SELECT setting_value FROM site_settings WHERE setting_key = ?', [SETTING_KEY])
  let raw = row?.setting_value
  if (typeof raw === 'string') {
    try {
      raw = JSON.parse(raw)
    } catch {
      raw = null
    }
  }
  return mapStored(raw)
}

export async function saveHomeAnnouncementConfig(data) {
  const existing = await getHomeAnnouncementConfig()
  const merged = {
    ...existing,
    ...data,
    textI18n: data.textI18n ?? existing.textI18n,
    hotActivityI18n: data.hotActivityI18n ?? existing.hotActivityI18n,
  }
  const normalized = normalizeConfig(merged)
  const payload = {
    enabled: normalized.enabled,
    link: normalized.link,
    text: primaryFromI18n(normalized.textI18n),
    hotActivity: primaryFromI18n(normalized.hotActivityI18n),
    text_i18n: serializeI18n(normalized.textI18n),
    hot_activity_i18n: serializeI18n(normalized.hotActivityI18n),
  }

  const existingRow = await queryOne('SELECT setting_key FROM site_settings WHERE setting_key = ?', [SETTING_KEY])
  const json = JSON.stringify(payload)
  if (existingRow) {
    await execute('UPDATE site_settings SET setting_value = ? WHERE setting_key = ?', [json, SETTING_KEY])
  } else {
    await execute('INSERT INTO site_settings (setting_key, setting_value) VALUES (?, ?)', [SETTING_KEY, json])
  }
  return mapStored(payload)
}

export async function ensureHomeAnnouncementSettings() {
  const row = await queryOne('SELECT setting_key FROM site_settings WHERE setting_key = ?', [SETTING_KEY])
  if (!row) await saveHomeAnnouncementConfig(DEFAULT_HOME_ANNOUNCEMENT)
}

export function toPublicHomeAnnouncement(config, locale = 'pt-BR') {
  const text = pickI18nText(config.textI18n, locale, config.text || '')
  const hotActivity = pickI18nText(config.hotActivityI18n, locale, config.hotActivity || '')
  return {
    enabled: Boolean(config.enabled) && Boolean(text.trim()),
    text,
    hotActivity,
    link: config.link || '/events',
    textI18n: config.textI18n,
    hotActivityI18n: config.hotActivityI18n,
  }
}

export function toAdminHomeAnnouncement(config) {
  return {
    enabled: Boolean(config.enabled),
    link: config.link || '/events',
    text: config.text || '',
    hotActivity: config.hotActivity || '',
    textI18n: config.textI18n || emptyI18nMap(),
    hotActivityI18n: config.hotActivityI18n || emptyI18nMap(),
  }
}
