/** Telegram / 微信 / Facebook 链接预览（Open Graph） */

const OG_LOCALE = {
  'pt-BR': 'pt_BR',
  'zh-CN': 'zh_CN',
  'en-US': 'en_US',
}

const OG_COPY = {
  'zh-CN': {
    title: 'Panda Herói - 精品电子游戏平台',
    description: '注册即享奖励，邀请好友共享收益。PG/JILI 热门电子，USDT 充提，随时随地畅玩。',
    registerTitle: 'Panda Herói - 邀请注册 · 新人专享奖励',
    inviteDescription: (code) => `邀请码 ${code} · 注册充值即享奖励，PG/JILI 热门电子，USDT 快捷充提。`,
  },
  'pt-BR': {
    title: 'Panda Herói - Plataforma de jogos eletrônicos',
    description: 'Cadastre-se e ganhe recompensas. Convide amigos e compartilhe ganhos. Slots PG/JILI, depósito e saque USDT, jogue a qualquer hora.',
    registerTitle: 'Panda Herói - Convite de cadastro · Bônus para novos jogadores',
    inviteDescription: (code) => `Código de convite ${code} · Cadastre-se, recarregue e ganhe bônus. Slots PG/JILI, depósito e saque USDT.`,
  },
  'en-US': {
    title: 'Panda Herói - Premium online slots',
    description: 'Sign up for rewards and invite friends to share earnings. Popular PG/JILI slots, USDT deposit and withdraw, play anytime.',
    registerTitle: 'Panda Herói - Invite to register · New player bonus',
    inviteDescription: (code) => `Invite code ${code} · Sign up, deposit and get rewards. Popular PG/JILI slots, fast USDT cash-in/out.`,
  },
}

function escapeAttr(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

function resolveCopy(locale) {
  return OG_COPY[locale] || OG_COPY['zh-CN']
}

export function buildSocialMetaTags({
  siteUrl,
  path = '/',
  inviteCode = '',
  locale = 'zh-CN',
} = {}) {
  const base = String(siteUrl || 'https://pginssollweb.cc').trim().replace(/\/$/, '')
  const safePath = String(path || '/').startsWith('/') ? path : `/${path}`
  const pageUrl = `${base}${safePath}`
  const image = `${base}/og-share-v7.jpg?l=${encodeURIComponent(locale)}`
  const copy = resolveCopy(locale)
  const code = String(inviteCode || '').trim()
  const isRegister = safePath.startsWith('/register') || Boolean(code)
  const title = isRegister ? copy.registerTitle : copy.title
  const description = code ? copy.inviteDescription(code) : copy.description
  const ogLocale = OG_LOCALE[locale] || 'zh_CN'

  return `
    <meta name="description" content="${escapeAttr(description)}" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="Panda Herói" />
    <meta property="og:title" content="${escapeAttr(title)}" />
    <meta property="og:description" content="${escapeAttr(description)}" />
    <meta property="og:url" content="${escapeAttr(pageUrl)}" />
    <meta property="og:image" content="${escapeAttr(image)}" />
    <meta property="og:image:secure_url" content="${escapeAttr(image)}" />
    <meta property="og:image:type" content="image/jpeg" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:locale" content="${ogLocale}" />
    <meta property="og:updated_time" content="${new Date().toISOString()}" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${escapeAttr(title)}" />
    <meta name="twitter:description" content="${escapeAttr(description)}" />
    <meta name="twitter:image" content="${escapeAttr(image)}" />
  `.trim()
}

export function injectSocialMetaHtml(html, options) {
  const locale = options?.locale || 'zh-CN'
  const copy = resolveCopy(locale)
  const code = String(options?.inviteCode || '').trim()
  const isRegister = String(options?.path || '/').startsWith('/register') || Boolean(code)
  const title = isRegister ? copy.registerTitle : copy.title
  const block = buildSocialMetaTags(options)
  const marker = '<!-- PG_SOCIAL_META -->'
  let next = html
  if (next.includes(marker)) {
    next = next.replace(new RegExp(`${marker}[\\s\\S]*?${marker}`), `${marker}\n    ${block}\n    ${marker}`)
  } else {
    next = next.replace('<head>', `<head>\n    ${marker}\n    ${block}\n    ${marker}`)
  }
  next = next.replace(/<html\s+lang="[^"]*"/, `<html lang="${locale}"`)
  next = next.replace(/<title>[^<]*<\/title>/, `<title>${escapeAttr(title)}</title>`)
  return next
}
