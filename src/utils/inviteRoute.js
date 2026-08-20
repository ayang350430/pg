/** 从 /register 路由或 query 中解析邀请码（兼容 ?code= 与 /register/code= 误链） */
export function parseRegisterInviteCode(routeLike) {
  const to = routeLike || {}
  const fromQuery = String(to.query?.code || to.query?.invite || '').trim()
  if (fromQuery) return fromQuery

  const path = String(to.path || '')
  if (!path.startsWith('/register')) return ''

  const rest = path.slice('/register'.length).replace(/^\//, '')
  if (!rest) return ''

  const segment = rest.split('/')[0]
  if (segment.startsWith('code=')) {
    return decodeURIComponent(segment.slice(5)).trim()
  }
  return decodeURIComponent(segment).trim()
}

export function isRegisterInvitePath(path) {
  return String(path || '').startsWith('/register')
}
