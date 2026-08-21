/** Telegram / 微信 / Facebook 链接预览（Open Graph） */
export function buildSocialMetaTags({
  siteUrl,
  path = '/',
  inviteCode = '',
} = {}) {
  const base = String(siteUrl || 'https://pginssollweb.cc').trim().replace(/\/$/, '')
  const safePath = String(path || '/').startsWith('/') ? path : `/${path}`
  const pageUrl = `${base}${safePath}`
  const image = `${base}/og-share.jpg`

  const isRegister = safePath.startsWith('/register') || Boolean(inviteCode)
  const title = isRegister
    ? 'Panda Herói - 邀请注册 · 新人专享奖励'
    : 'Panda Herói - 精品电子游戏平台'
  const description = inviteCode
    ? `邀请码 ${inviteCode} · 注册充值即享奖励，PG/JILI 热门电子，USDT 快捷充提。`
    : '注册即享奖励，邀请好友共享收益。PG/JILI 热门电子，USDT 充提，随时随地畅玩。'

  return `
    <meta name="description" content="${description}" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="Panda Herói" />
    <meta property="og:title" content="${title}" />
    <meta property="og:description" content="${description}" />
    <meta property="og:url" content="${pageUrl}" />
    <meta property="og:image" content="${image}" />
    <meta property="og:image:secure_url" content="${image}" />
    <meta property="og:image:type" content="image/jpeg" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:locale" content="zh_CN" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${title}" />
    <meta name="twitter:description" content="${description}" />
    <meta name="twitter:image" content="${image}" />
  `.trim()
}

export function injectSocialMetaHtml(html, options) {
  const block = buildSocialMetaTags(options)
  const marker = '<!-- PG_SOCIAL_META -->'
  if (html.includes(marker)) {
    return html.replace(new RegExp(`${marker}[\\s\\S]*?${marker}`), `${marker}\n    ${block}\n    ${marker}`)
  }
  return html.replace('<head>', `<head>\n    ${marker}\n    ${block}\n    ${marker}`)
}
