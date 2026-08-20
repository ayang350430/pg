import { execute, queryOne } from '../db.mjs'
import { config } from '../config.mjs'
import { leyPost, LEGACY_API_CODES } from './game.mjs'

const GAME_TYPE_CATEGORY = {
  1: 'live',
  2: 'slots',
  3: 'slots',
  4: 'sports',
  5: 'esports',
  6: 'fish',
  7: 'chess',
}

const API_PROVIDER = {
  PGS: 'pg',
  PG: 'pg',
  FCS: 'fc',
  FC: 'fc',
  PPS: 'pp',
  PP: 'pp',
  CQ9S: 'cq9',
  CQ9: 'cq9',
  JDBS: 'jdb',
  JDB: 'jdb',
  JILIS: 'jili',
  JILI: 'jili',
  WGS: 'wg',
  WG: 'wg',
  AGS: 'ag',
  AG: 'ag',
  DB: 'db',
  DBTY: 'db',
  DBDJ: 'db',
  DBDZ: 'db',
  DBBY: 'db',
}

const PROVIDER_COLORS = ['#c0392b', '#e67e22', '#3498db', '#9b59b6', '#1abc9c', '#f39c12', '#e74c3c']

/** 同一厂商 PG/PGS 等同源接口共用 id，避免列表重复 */
function gameId(provider, gameCode) {
  return `${provider}-${gameCode}`
}

/** 旧线路（PG/PP 等）与 S 线路重复时，删除旧线路记录 */
const MIRROR_API_CODES = LEGACY_API_CODES

function pickTitle(item) {
  const langs = item.lang_params || []
  const br = langs.find((l) => l.code === 'BR')
  const en = langs.find((l) => l.code === 'EN')
  return br?.title || en?.title || item.title || item.gameCode
}

function pickImage(item) {
  const en = String(item.img_en || '').trim()
  const img = String(item.img || '').trim()
  const blocked = (u) => /xh-img\.com|falicdn/i.test(u)
  if (en && !blocked(en)) return en
  if (img && !blocked(img)) return img
  return en || img
}

async function fetchAllGames(apiCode) {
  const list = []
  let page = 1
  let lastPage = 1
  while (page <= lastPage) {
    const res = await leyPost('gamelist', {
      api_code: apiCode,
      currency: config.gameApi.currency,
      status: 1,
      maintenance: 1,
      page,
      pageSize: 100,
    })
    if (!res || Number(res.Code) !== 0) break
    const data = res.Data?.data || []
    list.push(...data)
    lastPage = Number(res.Data?.last_page || 1)
    page += 1
  }
  return list
}

export async function syncGamesFromUpstream(apiCodes = ['PGS', 'FCS', 'PPS', 'CQ9S', 'JDBS', 'JILIS', 'WGS', 'AGS']) {
  if (!config.gameApi.enabled) {
    throw new Error('GAME_API_ENABLED 未开启')
  }

  let total = 0
  for (const apiCode of apiCodes) {
    const items = await fetchAllGames(apiCode)
    const provider = API_PROVIDER[apiCode] || apiCode.toLowerCase()
    let i = 0
    for (const item of items) {
      if (Number(item.status) !== 1) continue
      const gameCode = String(item.gameCode || '')
      if (!gameCode) continue
      const id = gameId(provider, gameCode)
      const gameType = String(item.gameType || '3')
      const category = GAME_TYPE_CATEGORY[Number(gameType)] || 'slots'
      const name = item.title || pickTitle(item)
      const namePt = pickTitle(item)
      const image = pickImage(item)
      const color = PROVIDER_COLORS[i % PROVIDER_COLORS.length]
      const hot = i < 12 ? 1 : 0
      i += 1

      await execute(
        `INSERT INTO games (id, name, name_pt, provider, api_code, game_code, game_type, category, color, hot, image, image_remote)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           name = VALUES(name),
           name_pt = VALUES(name_pt),
           provider = VALUES(provider),
           api_code = VALUES(api_code),
           game_code = VALUES(game_code),
           game_type = VALUES(game_type),
           category = VALUES(category),
           image_remote = VALUES(image),
           image = IF(image LIKE '/uploads/games/%', image, VALUES(image)),
           hot = GREATEST(hot, VALUES(hot))`,
        [id, name, namePt, provider, apiCode, gameCode, gameType, category, color, hot, image, image],
      )
      total += 1
    }
    console.log(`[sync] ${apiCode}: ${items.length} 条`)
  }
  const removed = await cleanupDuplicateGames()
  if (removed > 0) console.log(`[sync] 已清理重复游戏 ${removed} 条`)
  return total
}

/** 删除镜像接口与旧 seed 产生的重复行 */
export async function cleanupDuplicateGames() {
  let removed = 0
  const r1 = await execute(
    `DELETE g1 FROM games g1
     INNER JOIN games g2
       ON g1.provider = g2.provider
       AND g1.game_code = g2.game_code
       AND g1.game_code IS NOT NULL AND g1.game_code != ''
       AND g1.id != g2.id
     WHERE g1.api_code IN (${MIRROR_API_CODES.map(() => '?').join(', ')})
       AND (g2.api_code IS NULL OR g2.api_code = '' OR g2.api_code NOT IN (${MIRROR_API_CODES.map(() => '?').join(', ')}))`,
    [...MIRROR_API_CODES, ...MIRROR_API_CODES],
  )
  removed += r1?.affectedRows || 0

  const r2 = await execute(
    `DELETE g1 FROM games g1
     INNER JOIN games g2
       ON g1.provider = g2.provider
       AND g1.name = g2.name
       AND (g1.game_code IS NULL OR g1.game_code = '')
       AND g2.game_code IS NOT NULL AND g2.game_code != ''
       AND g1.id != g2.id`,
  )
  removed += r2?.affectedRows || 0
  return removed
}

/** 将库里旧 api_code（PG/PP 等）批量改为 S 线路 */
export async function migrateGamesToSApiCodes() {
  const pairs = [
    ['PG', 'PGS'],
    ['FC', 'FCS'],
    ['PP', 'PPS'],
    ['CQ9', 'CQ9S'],
    ['JDB', 'JDBS'],
    ['JILI', 'JILIS'],
    ['WG', 'WGS'],
    ['AG', 'AGS'],
  ]
  let total = 0
  for (const [legacy, s] of pairs) {
    const r = await execute('UPDATE games SET api_code = ? WHERE api_code = ?', [s, legacy])
    total += r?.affectedRows || 0
  }
  return total
}

export async function ensureSyncProviders() {
  const extra = [
    { id: 'wg', label: 'WG', color: '#16a085' },
    { id: 'db', label: 'DB体育', color: '#2980b9' },
    { id: 'ag', label: 'AG', color: '#8e44ad' },
  ]
  for (const p of extra) {
    const exists = await queryOne('SELECT id FROM providers WHERE id = ?', [p.id])
    if (!exists) {
      await execute('INSERT INTO providers (id, label, color) VALUES (?, ?, ?)', [p.id, p.label, p.color])
    }
  }
}
