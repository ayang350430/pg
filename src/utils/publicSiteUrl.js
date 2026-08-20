const configured = String(import.meta.env.VITE_PUBLIC_SITE_URL || '').trim().replace(/\/$/, '')

const PRODUCTION_HOSTS = {
  'pginssollweb.cc': 'https://pginssollweb.cc',
  'www.pginssollweb.cc': 'https://pginssollweb.cc',
}

let runtimeOrigin = ''

function normalize(url) {
  return String(url || '').trim().replace(/\/$/, '')
}

function isLocalDevUrl(url) {
  return /localhost|127\.0\.0\.1|:5180\b/i.test(String(url || ''))
}

function readInjectedOrigin() {
  if (typeof window === 'undefined') return ''
  return normalize(window.__PG_PUBLIC_SITE_URL__)
}

export function setPublicSiteOrigin(url) {
  const next = normalize(url)
  if (next && !isLocalDevUrl(next)) runtimeOrigin = next
}

/** 启动时从 index 注入值 / 后端配置拉取正式域名 */
export async function loadPublicSiteUrl() {
  const injected = readInjectedOrigin()
  if (injected) setPublicSiteOrigin(injected)

  try {
    const res = await fetch('/api/site/config', { cache: 'no-store' })
    const json = await res.json()
    if (json?.ok && json?.data?.publicSiteUrl && !isLocalDevUrl(json.data.publicSiteUrl)) {
      setPublicSiteOrigin(json.data.publicSiteUrl)
    }
  } catch {
    /* offline / api down — keep injected or build-time url */
  }
}

function isIpHost(host) {
  return /^\d{1,3}(?:\.\d{1,3}){3}$/.test(String(host || ''))
}

export function getPublicSiteOrigin() {
  if (typeof window !== 'undefined') {
    const host = window.location?.hostname || ''
    // 纯 IP 入口（国内反代）：始终用当前地址，避免写回未备案域名
    if (isIpHost(host) && window.location?.origin) {
      return normalize(window.location.origin)
    }
    if (PRODUCTION_HOSTS[host]) return PRODUCTION_HOSTS[host]
  }

  if (runtimeOrigin && !isLocalDevUrl(runtimeOrigin)) return runtimeOrigin

  const injected = readInjectedOrigin()
  if (injected && !isLocalDevUrl(injected)) return injected

  if (configured && !isLocalDevUrl(configured)) return configured

  if (typeof window !== 'undefined') {
    const origin = window.location?.origin || ''
    if (origin && !isLocalDevUrl(origin)) return origin
  }

  return ''
}

function sanitizeInviteBase(base) {
  const normalized = normalize(base)
  if (!normalized || !isLocalDevUrl(normalized)) return normalized
  if (typeof window !== 'undefined') {
    const host = window.location?.hostname || ''
    if (PRODUCTION_HOSTS[host]) return PRODUCTION_HOSTS[host]
  }
  const injected = readInjectedOrigin()
  if (injected && !isLocalDevUrl(injected)) return injected
  if (configured && !isLocalDevUrl(configured)) return configured
  return ''
}

export function buildRegisterInviteLink(code) {
  const inviteCode = String(code || '').trim()
  const base = sanitizeInviteBase(getPublicSiteOrigin())
  if (!inviteCode || !base) return ''
  return `${base}/register?code=${encodeURIComponent(inviteCode)}`
}

export function isLocalInviteLink(link) {
  return isLocalDevUrl(link)
}

export function pickInviteLink(_apiLink, code) {
  return buildRegisterInviteLink(code)
}
