function normalizeSiteUrl(url) {
  return String(url || '').trim().replace(/\/$/, '')
}

function isLocalDevUrl(url) {
  return /^(https?:\/\/)?(localhost|127\.0\.0\.1)(:\d+)?/i.test(String(url || ''))
}

function isProductionHost(host) {
  return String(host || '').split(':')[0].toLowerCase().includes('pginssollweb.cc')
}

function resolveRequestProto(req) {
  const forwarded = String(
    req?.headers?.['x-forwarded-proto'] || req?.headers?.['x-scheme'] || '',
  )
    .split(',')[0]
    ?.trim()
    .toLowerCase()
  if (forwarded === 'https' || forwarded === 'http') return forwarded
  return req?.secure ? 'https' : 'http'
}

/** 解析对外站点根 URL（邀请链接、回调等） */
export function resolvePublicSiteUrl(req, configuredUrl) {
  // 反代强制入口（如纯 IP：http://118.31.55.45），优先于 PUBLIC_SITE_URL
  const forced = normalizeSiteUrl(req?.headers?.['x-pg-public-base'])
  if (forced && !isLocalDevUrl(forced)) return forced

  const forwardedProto = resolveRequestProto(req)
  const forwardedHost = String(req?.headers?.['x-forwarded-host'] || '').split(',')[0]?.trim()
  if (forwardedHost && !isLocalDevUrl(forwardedHost)) {
    const hostName = forwardedHost.split(':')[0]
    const proto = isProductionHost(hostName) ? 'https' : forwardedProto || 'http'
    return `${proto}://${forwardedHost}`
  }

  const configured = normalizeSiteUrl(configuredUrl)
  if (configured && !isLocalDevUrl(configured)) return configured

  const host = String(req?.headers?.host || '').trim()
  if (host && !isLocalDevUrl(host)) {
    const hostName = host.split(':')[0]
    const proto = isProductionHost(hostName) ? 'https' : forwardedProto
    return `${proto}://${host}`
  }

  const origin = normalizeSiteUrl(req?.headers?.origin)
  if (origin && !isLocalDevUrl(origin)) return origin

  const referer = req?.headers?.referer
  if (referer) {
    try {
      const u = new URL(referer)
      const base = `${u.protocol}//${u.host}`
      if (!isLocalDevUrl(base)) return base
    } catch {
      /* ignore */
    }
  }

  if (configured) return configured

  const hostName = String(req?.headers?.host || forwardedHost || '').split(':')[0].trim()
  if (hostName.includes('pginssollweb.cc')) return 'https://pginssollweb.cc'

  return 'https://pginssollweb.cc'
}

export function buildRegisterInviteLink(req, inviteCode, configuredUrl) {
  const code = String(inviteCode || '').trim()
  if (!code) return ''
  const base = resolvePublicSiteUrl(req, configuredUrl)
  return `${base}/register?code=${encodeURIComponent(code)}`
}
