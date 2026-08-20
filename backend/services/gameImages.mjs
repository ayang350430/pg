import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { query, execute } from '../db.mjs'
import { fetchProxiedImage, isAllowedProxyUrl } from './mediaProxy.mjs'
import { applyGameImageFallback } from './gameImageFallback.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const GAME_UPLOAD_ROOT = path.resolve(__dirname, '../../public/uploads/games')
const URL_BASE = '/uploads/games'

const MIME_EXT = {
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'image/avif': '.avif',
}

const MIRROR_URL_TIMEOUT_MS = 15000
const MIRROR_GAME_TIMEOUT_MS = 45000
const MIRROR_MAX_URL_CANDIDATES = 8

/** 旧种子 id 与已镜像 API 游戏 id 的对应 */
const LOCAL_IMAGE_ALIAS = {
  'candy-bonanza': 'pg-100',
}

function apiBetImageCandidates(game) {
  const provider = String(game?.provider || '').trim().toLowerCase()
  const codes = new Set()
  const gameCode = String(game?.game_code || '').trim()
  if (gameCode) codes.add(gameCode.toLowerCase())
  const idMatch = String(game?.id || '').match(/^[a-z]+-(.+)$/i)
  if (idMatch?.[1]) codes.add(idMatch[1].toLowerCase())
  if (!provider || !codes.size) return []

  const urls = []
  for (const code of codes) {
    urls.push(`https://cdn.api-bet.com/game/image/square/${provider}/en/${code}.webp`)
    urls.push(`https://cdn.api-bet.com/game/image/square/${provider}/br/${code}.webp`)
  }
  return urls
}

/** 超时处理 */
function withTimeout(promise, ms, label = 'timeout') {
  let timer
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(label)), ms)
    }),
  ]).finally(() => clearTimeout(timer))
}

/** 获取游戏上传根目录 */
export function resolveGameUploadRoot() {
  return GAME_UPLOAD_ROOT
}

/** 判断是否为本地游戏图片 */
export function isLocalGameImage(url) {
  const u = String(url || '').trim()
  return u.startsWith('/uploads/games/')
}

/** 判断是否为远程游戏图片 */
export function isRemoteGameImage(url) {
  const u = String(url || '').trim()
  if (!u) return false
  if (isLocalGameImage(u)) return false
  return /^https?:\/\//i.test(u)
}

/** 从 URL 获取图片扩展名 */
function extFromUrl(url) {
  try {
    const pathname = new URL(url).pathname.toLowerCase()
    const m = pathname.match(/\.(jpe?g|png|webp|gif|avif)$/)
    if (m) return `.${m[1].replace('jpeg', 'jpg')}`
  } catch { /* ignore */ }
  return ''
}

/** 从 Content-Type 获取图片扩展名 */
function extFromContentType(contentType) {
  const mime = String(contentType || '').split(';')[0].trim().toLowerCase()
  return MIME_EXT[mime] || ''
}

/** 安全分割值 */
function safeSegment(value) {
  return String(value || 'unknown')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80) || 'unknown'
}

/** 获取本地游戏图片路径 */
export function localGameImagePath(game, ext = '.webp') {
  const provider = safeSegment(game.provider || 'misc')
  const id = safeSegment(game.id || game.game_code || 'game')
  const filename = `${id}${ext}`
  return {
    abs: path.join(GAME_UPLOAD_ROOT, provider, filename),
    url: `${URL_BASE}/${provider}/${filename}`,
    filename,
  }
}

/** 确保游戏上传目录存在 */
export async function ensureGameUploadDirs() {
  await fs.mkdir(GAME_UPLOAD_ROOT, { recursive: true })
}

/** 判断文件是否存在 */
async function fileExists(filePath) {
  try {
    await fs.access(filePath)
    return true
  } catch {
    return false
  }
}

/** 收集镜像 URL 候选 */
export function collectMirrorUrlCandidates(game, remoteUrl) {
  const urls = []
  const add = (u) => {
    const s = String(u || '').trim()
    if (s && isAllowedProxyUrl(s) && !urls.includes(s)) urls.push(s)
  }

  add(remoteUrl)

  const u = String(remoteUrl || '')
  if (u.includes('xh-img.com')) {
    add(u.replace('/EN/', '/BR/'))
    add(u.replace('/EN/', '/CN/'))
    add(u.replace('/EN/', '/ZH/'))
    add(u.replace('/subgame/PPS/EN/', '/subgame/PPS/'))
    add(u.replace('/subgame/PGS/EN/', '/subgame/PGS/'))
    add(u.replace('/subgame/', '/'))
  }

  const fallback = applyGameImageFallback({
    id: game?.id,
    name: game?.name,
    name_pt: game?.name_pt,
    provider: game?.provider,
    game_code: game?.game_code,
    image: remoteUrl,
  })
  if (fallback?.image) add(fallback.image)

  for (const apiBetUrl of apiBetImageCandidates(game)) add(apiBetUrl)

  return urls
}

/** 复制本地别名图片 */
async function copyLocalAliasIfExists(game) {
  const aliasId = LOCAL_IMAGE_ALIAS[game?.id]
  if (!aliasId) return null

  const src = localGameImagePath({ ...game, id: aliasId })
  const target = localGameImagePath(game)
  if (!(await fileExists(src.abs))) return null

  await fs.mkdir(path.dirname(target.abs), { recursive: true })
  await fs.copyFile(src.abs, target.abs)
  return { url: target.url, source: `local:${src.url}` }
}

/** 从远程 URL 下载图片到本地磁盘（多 URL 重试） */
export async function downloadGameImageToDisk(game, remoteUrl) {
  const candidates = collectMirrorUrlCandidates(game, remoteUrl).slice(0, MIRROR_MAX_URL_CANDIDATES)
  if (!candidates.length) throw new Error('empty_url')

  return withTimeout((async () => {
    let lastErr = null
    for (const url of candidates) {
      try {
        const { buffer, contentType } = await withTimeout(
          fetchProxiedImage(url),
          MIRROR_URL_TIMEOUT_MS,
          'url_timeout',
        )
        if (!buffer?.length || buffer.length < 64) throw new Error('empty_image')

        const ext = extFromContentType(contentType) || extFromUrl(url) || '.webp'
        const target = localGameImagePath(game, ext)
        await fs.mkdir(path.dirname(target.abs), { recursive: true })
        await fs.writeFile(target.abs, buffer)
        return { url: target.url, source: url }
      } catch (err) {
        lastErr = err
      }
    }
    throw lastErr || new Error('图片拉取失败')
  })(), MIRROR_GAME_TIMEOUT_MS, 'game_timeout')
}

/** 单条游戏封面本地化 */
export async function mirrorGameImage(game, { force = false } = {}) {
  if (!game?.id) return { ok: false, reason: 'invalid' }

  const current = String(game.image || '').trim()
  const remote = String(game.image_remote || game.image || '').trim()
  const target = localGameImagePath(game)

  if (await fileExists(target.abs)) {
    const localUrl = isLocalGameImage(current) ? current : target.url
    if (!isLocalGameImage(current)) {
      await execute(
        `UPDATE games SET image = ? WHERE id = ?`,
        [localUrl, game.id],
      )
    }
    return { ok: true, skipped: true, url: localUrl }
  }

  const source = isRemoteGameImage(remote) ? remote : (isRemoteGameImage(current) ? current : '')
  if (!source) return { ok: false, reason: 'no_remote' }

  try {
    const aliasCopy = await copyLocalAliasIfExists(game)
    const { url: localUrl, source: mirroredFrom } = aliasCopy
      ? aliasCopy
      : await downloadGameImageToDisk(game, source)
    await execute(
      `UPDATE games SET image = ?, image_remote = ? WHERE id = ?`,
      [localUrl, mirroredFrom, game.id],
    )
    return { ok: true, url: localUrl, remote: mirroredFrom }
  } catch (err) {
    const reason = String(err?.message || err || 'download_failed')
    return { ok: false, reason, remote: source }
  }
}

/** 批量本地化游戏封面 */
export async function mirrorAllGameImages({
  force = false,
  provider = '',
  limit = 0,
  dryRun = false,
  onProgress,
} = {}) {
  await ensureGameUploadDirs()

  let sql = `SELECT id, name, provider, game_code AS gameCode, image, image_remote AS imageRemote
             FROM games WHERE 1=1`
  const params = []

  if (provider && provider !== 'all') {
    sql += ' AND provider = ?'
    params.push(String(provider).toLowerCase())
  }

  if (!force) {
    sql += " AND (image IS NULL OR image = '' OR image NOT LIKE '/uploads/games/%')"
  }

  sql += ' ORDER BY hot DESC, provider, id'
  if (limit > 0) {
    sql += ` LIMIT ${Math.max(1, Number(limit))}`
  }

  const rows = await query(sql, params)
  const stats = { total: rows.length, ok: 0, skipped: 0, failed: 0, errors: [] }

  for (let i = 0; i < rows.length; i += 1) {
    const game = {
      id: rows[i].id,
      name: rows[i].name,
      provider: rows[i].provider,
      game_code: rows[i].gameCode,
      image: rows[i].image,
      image_remote: rows[i].imageRemote,
    }

    if (dryRun) {
      stats.ok += 1
      onProgress?.({ index: i + 1, total: rows.length, game, dryRun: true })
      continue
    }

    const index = i + 1
    const remote = String(game.image_remote || game.image || '').trim()
    console.log(`[mirror] [${index}/${rows.length}] 开始 ${game.id} ← ${remote.slice(0, 80)}`)

    const result = await mirrorGameImage(game, { force })
    if (result.skipped) stats.skipped += 1
    else if (result.ok) stats.ok += 1
    else {
      stats.failed += 1
      if (stats.errors.length < 20) {
        stats.errors.push({ id: game.id, name: game.name, reason: result.reason, remote: result.remote })
      }
    }

    onProgress?.({ index: i + 1, total: rows.length, game, result })

    if ((i + 1) % 10 === 0) {
      await new Promise((r) => setTimeout(r, 50))
    }
  }

  return stats
}
