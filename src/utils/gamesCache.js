/** 内存缓存：切换厂商/分类时先出旧数据，后台再刷新 */
const store = new Map()
const TTL_MS = 5 * 60 * 1000

export function gamesCacheKey(params = {}) {
  return JSON.stringify({
    provider: params.provider || 'all',
    category: params.category || '',
    q: params.q || '',
  })
}

export function getGamesCache(params) {
  const hit = store.get(gamesCacheKey(params))
  if (!hit) return null
  return hit.list
}

export function getGamesCacheMeta(params) {
  return store.get(gamesCacheKey(params)) || null
}

export function isGamesCacheFresh(params) {
  const hit = store.get(gamesCacheKey(params))
  if (!hit) return false
  return Date.now() - hit.at < TTL_MS
}

export function setGamesCache(params, list) {
  store.set(gamesCacheKey(params), {
    list: Array.isArray(list) ? list : [],
    at: Date.now(),
  })
}
