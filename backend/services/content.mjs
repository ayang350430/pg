import { query, queryOne } from '../db.mjs'
import { config } from '../config.mjs'
import { parseI18nJson, primaryFromI18n, activityVisibleForLocaleMaps } from './i18nContent.mjs'
import { applyGameListImageFallbacks } from './gameImageFallback.mjs'

export { getBanners, ensureDefaultBanners } from './banners.mjs'

const PROVIDER_ORDER = ['pg', 'jdb', 'jili', 'pp', 'cq9', 'fc', 'lgd', 'wg', 'db', 'booongo', 'evoplay', 'habanero']

const gamesListCache = new Map()
const GAMES_LIST_TTL_MS = 30_000

function gamesCacheKey(filters = {}) {
  return [
    filters.provider || '',
    filters.category || '',
    filters.q || '',
    config.gameApi.enabled ? '1' : '0',
  ].join('|')
}

export function invalidateGamesListCache() {
  gamesListCache.clear()
}

function sortProviders(rows) {
  const rank = new Map(PROVIDER_ORDER.map((id, i) => [id, i]))
  return [...rows].sort((a, b) => {
    const ra = rank.has(a.id) ? rank.get(a.id) : 999
    const rb = rank.has(b.id) ? rank.get(b.id) : 999
    if (ra !== rb) return ra - rb
    return String(a.id).localeCompare(String(b.id))
  })
}

// 获取提供商
export async function getProviders() {
  const rows = await query('SELECT id, label, color FROM providers')
  return sortProviders(rows)
}

// 获取公告
export async function getNotices() {
  return query('SELECT id, title, content, created_at AS createdAt FROM notices ORDER BY id')
}

const GAME_FIELDS_BASE = 'id, name, name_pt AS namePt, provider, category, color, hot, image'
const GAME_FIELDS_EXT =
  'id, name, name_pt AS namePt, provider, api_code AS apiCode, game_code AS gameCode, game_type AS gameType, category, color, hot, image'

let gameFieldsCache = null

async function getGameFields() {
  if (gameFieldsCache) return gameFieldsCache
  try {
    const row = await queryOne(
      `SELECT COUNT(*) AS c FROM information_schema.columns
       WHERE table_schema = DATABASE() AND table_name = 'games' AND column_name = 'api_code'`,
    )
    gameFieldsCache = Number(row?.c) > 0 ? GAME_FIELDS_EXT : GAME_FIELDS_BASE
  } catch {
    gameFieldsCache = GAME_FIELDS_BASE
  }
  return gameFieldsCache
}

const API_CODE_PRIORITY = {
  PGS: 40,
  FCS: 40,
  PPS: 40,
  CQ9S: 40,
  JDBS: 40,
  JILIS: 40,
  WGS: 40,
  AGS: 40,
  PG: 10,
  FC: 10,
  PP: 10,
  CQ9: 10,
  JDB: 10,
  JILI: 10,
  WG: 10,
  AG: 10,
  DB: 10,
  DBTY: 10,
  DBDJ: 10,
  DBDZ: 10,
  DBBY: 10,
}

function gameRowScore(g) {
  let score = 0
  if (g.gameCode) score += 100
  if (g.image) score += 50
  if (g.hot) score += 20
  score += API_CODE_PRIORITY[g.apiCode] || 20
  return score
}

/** 同一 provider + game_code（或 name）只保留一条，避免 PG/PGS 双份展示 */
function dedupeGames(rows) {
  const map = new Map()
  for (const g of rows) {
    const key = g.gameCode
      ? `${g.provider}:${g.gameCode}`
      : `${g.provider}:name:${g.name}`
    const prev = map.get(key)
    if (!prev || gameRowScore(g) > gameRowScore(prev)) {
      map.set(key, g)
    }
  }
  return [...map.values()].sort((a, b) => {
    const aLocal = String(a.image || '').startsWith('/uploads/games/') ? 0 : 1
    const bLocal = String(b.image || '').startsWith('/uploads/games/') ? 0 : 1
    if (aLocal !== bLocal) return aLocal - bLocal
    if (Number(b.hot) !== Number(a.hot)) return Number(b.hot) - Number(a.hot)
    return String(a.id).localeCompare(String(b.id))
  })
}

// 获取游戏
export async function getGames(filters = {}) {
  const key = gamesCacheKey(filters)
  const hit = gamesListCache.get(key)
  if (hit && Date.now() - hit.at < GAMES_LIST_TTL_MS) {
    return hit.data
  }

  const fields = await getGameFields()
  const hasApiFields = fields.includes('game_code')
  let sql = `SELECT ${fields} FROM games WHERE 1=1`
  const params = []
  if (config.gameApi.enabled && hasApiFields) {
    sql += " AND game_code IS NOT NULL AND game_code != ''"
  }
  if (filters.provider && filters.provider !== 'all') {
    sql += ' AND provider = ?'
    params.push(filters.provider)
  }
  if (filters.category && filters.category !== 'all') {
    if (filters.category === 'popular') {
      sql += ' AND hot = 1'
    } else {
      sql += ' AND category = ?'
      params.push(filters.category)
    }
  }
  if (filters.q) {
    sql += ' AND (name LIKE ? OR name_pt LIKE ?)'
    const like = `%${filters.q}%`
    params.push(like, like)
  }
  sql += " ORDER BY (image LIKE '/uploads/games/%') DESC, hot DESC, id"
  const rows = await query(sql, params)
  const data = applyGameListImageFallbacks(dedupeGames(rows.map((g) => ({ ...g, hot: !!g.hot }))))
  gamesListCache.set(key, { at: Date.now(), data })
  if (gamesListCache.size > 80) {
    const oldest = [...gamesListCache.entries()].sort((a, b) => a[1].at - b[1].at)
    for (let i = 0; i < oldest.length - 60; i += 1) gamesListCache.delete(oldest[i][0])
  }
  return data
}

const CATEGORY_ORDER = ['popular', 'slots', 'live', 'fish', 'sports', 'chess', 'hall', 'esports', 'vivo']

async function gamesBaseWhere() {
  const fields = await getGameFields()
  const hasApiFields = fields.includes('game_code')
  let where = '1=1'
  if (config.gameApi.enabled && hasApiFields) {
    where += " AND game_code IS NOT NULL AND game_code != ''"
  }
  return where
}

/** 返回后台实际存在的游戏分类（含热门） */
export async function getGameCategories() {
  const where = await gamesBaseWhere()
  const rows = await query(`SELECT category, COUNT(*) AS count FROM games WHERE ${where} GROUP BY category`)
  const hotRow = await queryOne(`SELECT COUNT(*) AS count FROM games WHERE ${where} AND hot = 1`)
  const hotCount = Number(hotRow?.count) || 0

  const list = rows.map((r) => ({ id: r.category, count: Number(r.count) || 0 }))
  if (hotCount > 0 && !list.some((c) => c.id === 'popular')) {
    list.unshift({ id: 'popular', count: hotCount })
  }

  const rank = new Map(CATEGORY_ORDER.map((id, i) => [id, i]))
  return list.sort((a, b) => {
    const ra = rank.has(a.id) ? rank.get(a.id) : 999
    const rb = rank.has(b.id) ? rank.get(b.id) : 999
    if (ra !== rb) return ra - rb
    return String(a.id).localeCompare(String(b.id))
  })
}

// 获取游戏 by ID
export async function getGameById(gameId) {
  const fields = await getGameFields()
  const row = await queryOne(`SELECT ${fields} FROM games WHERE id = ?`, [gameId])
  return row ? { ...row, hot: !!row.hot } : null
}

// 获取充值选项
export async function getRechargeOptions() {
  return query('SELECT id, money, gift FROM recharge_options ORDER BY money ASC')
}

// 映射公共活动
function mapPublicActivity(row) {
  const titleI18n = parseI18nJson(row.title_i18n, row.title)
  const stubI18n = parseI18nJson(row.stub_i18n, row.stub)
  const contentI18n = parseI18nJson(row.content_i18n, row.content)
  return {
    id: row.id,
    title: primaryFromI18n(titleI18n, row.title),
    stub: primaryFromI18n(stubI18n, row.stub),
    content: primaryFromI18n(contentI18n, row.content),
    titleI18n,
    stubI18n,
    contentI18n,
    image: row.image,
    linkPath: row.linkPath || row.link_path || '',
    category: row.category || 'promo',
  }
}

// 获取活动
export async function getActivities(locale) {
  const rows = await query(
    `SELECT id, title, stub, image, content, link_path AS linkPath, category,
            title_i18n, stub_i18n, content_i18n
     FROM activities ORDER BY id`,
  )
  const items = rows.map(mapPublicActivity)
  if (!locale) return items
  return items.filter((item) =>
    activityVisibleForLocaleMaps(
      item.titleI18n,
      item.stubI18n,
      item.contentI18n,
      item.title,
      locale,
    ),
  )
}

// 获取活动 by ID
export async function getActivityById(id) {
  const row = await queryOne(
    `SELECT id, title, stub, image, content, link_path AS linkPath, category,
            title_i18n, stub_i18n, content_i18n
     FROM activities WHERE id = ?`,
    [Number(id)],
  )
  return row ? mapPublicActivity(row) : null
}

// 获取CMS by 类型
export async function getCmsByType(type) {
  const row = await queryOne(
    'SELECT type, title, content, content_i18n FROM cms_contents WHERE type = ?',
    [Number(type)],
  )
  if (!row) return null
  const contentI18n = parseI18nJson(row.content_i18n, row.content)
  return {
    type: row.type,
    title: row.title,
    content: primaryFromI18n(contentI18n, row.content || ''),
    contentI18n,
  }
}

// 获取返利
export async function getRebates(userId) {
  const rows = await query(
    'SELECT id, user_id AS userId, money, memo, created_at AS createdAt FROM rebates WHERE user_id = ? ORDER BY id DESC',
    [userId],
  )
  return rows.map((row) => ({
    ...row,
    money: Number(row.money) || 0,
  }))
}

// 获取投注
export async function getBets(userId, { from, to } = {}) {
  let sql = 'SELECT id, user_id AS userId, game_name AS gameName, bet_amount AS betAmount, net_amount AS netAmount, created_at AS createdAt FROM bets WHERE user_id = ?'
  const params = [userId]
  if (from) {
    sql += ' AND created_at >= ?'
    params.push(from)
  }
  if (to) {
    sql += ' AND created_at <= ?'
    params.push(to)
  }
  sql += ' ORDER BY id DESC'
  const rows = await query(sql, params)
  return rows.map((row) => ({
    ...row,
    betAmount: Number(row.betAmount) || 0,
    netAmount: Number(row.netAmount) || 0,
  }))
}

function maskUsername(seed) {
  const pool = 'abcdefghijklmnopqrstuvwxyz0123456789'
  const first = pool[Math.abs(seed) % pool.length]
  const last = pool[Math.abs(seed * 17 + 3) % pool.length]
  return `${first}****${last}`
}

/** 首页最新大奖玩家（基于游戏列表生成展示数据） */
export async function getBigWins(limit = 24) {
  let games = await getGames({ provider: 'all', category: 'slots' })
  let pool = games.filter((g) => g.image)
  if (!pool.length) {
    games = await getGames({ provider: 'all' })
    pool = games.filter((g) => g.image)
  }
  if (!pool.length) return []

  const count = Math.min(Math.max(limit, 12), pool.length * 2)
  const wins = []
  for (let i = 0; i < count; i += 1) {
    const game = pool[i % pool.length]
    const seed = i * 131 + String(game.id).split('').reduce((s, c) => s + c.charCodeAt(0), 0)
    const amount = 1200 + (seed % 88000)
    wins.push({
      id: `bw-${i}-${game.id}`,
      username: maskUsername(seed),
      amount,
      gameId: game.id,
      gameName: game.name,
      gameImage: game.image,
    })
  }
  return wins
}
