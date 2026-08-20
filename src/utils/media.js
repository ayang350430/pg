/** 本地 / data 直链；外链可选走服务端代理 */
export function resolveImageUrl(src, { proxy = false } = {}) {
  const url = String(src || '').trim()
  if (!url) return ''
  if (url.startsWith('/') || url.startsWith('data:')) return url
  if (!/^https?:\/\//i.test(url)) return url
  if (!proxy) return url
  return `/api/media/proxy?url=${encodeURIComponent(url)}`
}

// 本地镜像图片
export function isLocalMirroredImage(url) {
  return String(url || '').trim().startsWith('/uploads/games/')
}

// 游戏图片域名
export function gameImageHost(url) {
  try {
    return new URL(String(url || '').trim()).hostname.toLowerCase()
  } catch {
    return ''
  }
}

/** 外链封面一律优先走本站代理（大陆浏览器直连外 CDN 常超时/失败） */
export function preferGameImageProxy(url) {
  return Boolean(gameImageHost(url))
}

/** @deprecated 保留兼容；外链已不再“仅直链” */
export function isDirectOnlyImage() {
  return false
}

/** 按域名与重试阶段选择直链或代理（直连失败后一律可走本站代理，避免大陆打不开外链图） */
export function gameCoverImageSrc(raw, stage = 0) {
  const url = String(raw || '').trim()
  if (!url) return ''
  if (url.startsWith('/') || url.startsWith('data:')) return url
  const proxyFirst = preferGameImageProxy(url)
  const useProxy = proxyFirst ? stage % 2 === 0 : stage % 2 === 1
  return useProxy ? gameImageUrl(url) : directImageUrl(url)
}

/** 返回下一重试阶段，-1 表示已无更多策略 */
export function nextGameImageStage(raw, stage) {
  const url = String(raw || '').trim()
  if (!url) return -1
  if (url.startsWith('/') || url.startsWith('data:')) return -1
  const proxyFirst = preferGameImageProxy(url)
  // proxy-first: proxy → direct → proxy; direct-first (含 aybk 等): direct → proxy
  if (proxyFirst && stage < 2) return stage + 1
  if (!proxyFirst && stage < 1) return stage + 1
  return -1
}

/** 首页轮播：用户图床直链 */
export function bannerImageUrl(src) {
  return resolveImageUrl(src, { proxy: false })
}

/** 游戏封面：服务端代理（直链失败时回退使用） */
export function gameImageUrl(src) {
  return resolveImageUrl(src, { proxy: true })
}

/** 代理失败时回退直链 */
export function directImageUrl(src) {
  return resolveImageUrl(src, { proxy: false })
}

// 代理图片
export function proxyImageUrl(src) {
  return resolveImageUrl(src, { proxy: true })
}

// 预加载图片
export function preloadImages(urls, limit = 12, { proxy = true } = {}) {
  const list = urls.filter(Boolean).slice(0, limit)
  list.forEach((src) => {
    const img = new Image()
    img.decoding = 'async'
    img.src = resolveImageUrl(src, { proxy })
  })
}
