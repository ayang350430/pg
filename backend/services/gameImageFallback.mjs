import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const __dirname = dirname(fileURLToPath(import.meta.url))

/** 与 game.mjs 中 SEED_GAME_CODES 保持一致 */
const SEED_GAME_CODES = {
  'fortune-tiger': '126',
  'fortune-ox': '98',
  'fortune-rabbit': '1543462',
  'fortune-mouse': '68',
  'fortune-dragon': '169',
  'mahjong-ways': '65',
  'mahjong-ways2': '74',
  'lucky-neko': '89',
  'wild-bounty': '135',
  'captain-bounty': '54',
  'dragon-hunt': '57',
  'dragon-hunt2': '57',
  'treasures-aztec': '87',
  'leprechaun': '60',
  'qilin': '106',
  'wild-heist': '122',
  'money-tree': '131',
  'queen-bounty': '84',
  'gem-saviour': '62',
  'macau-dream': '79',
  'snow-rush': '53',
  'candy-bonanza': '100',
  'ganesha-fortune': '75',
  'speed-winner': '127',
}

const REMOTE_HOST_PATTERNS = ['xh-img.com', 'falicdn', 'cdn.api-bet.com']

let codeToImage = null
let nameToImage = null
let providerDefaultImage = null

function loadMaps() {
  if (codeToImage) return
  codeToImage = new Map()
  nameToImage = new Map()
  providerDefaultImage = new Map()

  let seedGames = []
  try {
    seedGames = JSON.parse(readFileSync(join(__dirname, '../data/games.json'), 'utf8'))
  } catch {
    seedGames = []
  }

  const seedById = new Map(seedGames.map((g) => [g.id, g]))

  for (const [slug, code] of Object.entries(SEED_GAME_CODES)) {
    const seed = seedById.get(slug)
    const image = String(seed?.image || '').trim()
    if (!image || !isDirectFriendlyImage(image)) continue
    codeToImage.set(String(code), image)
    codeToImage.set(slug, image)
  }

  for (const seed of seedGames) {
    const image = String(seed?.image || '').trim()
    if (!image || !isDirectFriendlyImage(image)) continue
    if (seed.name) nameToImage.set(seed.name, image)
    if (seed.namePt) nameToImage.set(seed.namePt, image)
    const provider = String(seed.provider || '').trim()
    if (provider && !providerDefaultImage.has(provider)) {
      providerDefaultImage.set(provider, image)
    }
  }
}

function isDirectFriendlyImage(url) {
  const u = String(url || '').toLowerCase()
  return u.includes('aybk.cn') || u.includes('cdn.bbrjogo.com') || u.includes('cdn.api-bet.com') || u.startsWith('/')
}

function needsFallback(url) {
  const u = String(url || '').toLowerCase()
  return REMOTE_HOST_PATTERNS.some((h) => u.includes(h))
}

function apiBetImageUrl(game) {
  const provider = String(game?.provider || '').trim().toLowerCase()
  let code = String(game?.game_code || '').trim()
  if (!code) {
    const idMatch = String(game?.id || '').match(/^[a-z]+-(.+)$/i)
    if (idMatch?.[1]) code = idMatch[1]
  }
  if (!provider || !code) return ''
  return `https://cdn.api-bet.com/game/image/square/${provider}/en/${code.toLowerCase()}.webp`
}

function lookupFallback(game) {
  loadMaps()
  const code = String(game?.game_code || '').trim()
  if (code && codeToImage.has(code)) return codeToImage.get(code)

  const idMatch = String(game?.id || '').match(/^[a-z]+-(.+)$/i)
  if (idMatch && codeToImage.has(idMatch[1])) return codeToImage.get(idMatch[1])

  const apiBet = apiBetImageUrl(game)
  if (apiBet) return apiBet

  const name = String(game?.name || '').trim()
  if (name && nameToImage.has(name)) return nameToImage.get(name)

  const namePt = String(game?.name_pt || game?.namePt || '').trim()
  if (namePt && nameToImage.has(namePt)) return nameToImage.get(namePt)

  const provider = String(game?.provider || '').trim()
  if (provider && providerDefaultImage.has(provider)) {
    return providerDefaultImage.get(provider)
  }

  const tiger = codeToImage.get('126')
  if (tiger) return tiger

  return ''
}

export function applyGameImageFallback(game) {
  if (!game || typeof game !== 'object') return game
  const current = String(game.image || '').trim()
  if (current.startsWith('/uploads/games/')) return game
  if (!current || !needsFallback(current)) return game

  const fallback = lookupFallback(game)
  if (!fallback || fallback === current) return game

  return { ...game, image: fallback, imageRemote: current }
}

export function applyGameListImageFallbacks(games) {
  return (games || []).map(applyGameImageFallback)
}
