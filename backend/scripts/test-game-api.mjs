import crypto from 'node:crypto'
import dotenv from 'dotenv'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

// 避免本机代理(127.0.0.1:7897)导致 Node fetch 连不上外网 API
for (const key of ['HTTP_PROXY', 'HTTPS_PROXY', 'ALL_PROXY', 'http_proxy', 'https_proxy', 'all_proxy']) {
  delete process.env[key]
}
process.env.NO_PROXY = '*'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
dotenv.config({ path: path.join(__dirname, '../.env') })

const sn = process.env.GAME_API_SN
const secretKey = process.env.GAME_API_SECRET
const baseUrl = process.env.GAME_API_BASE || 'https://ap.xh-api.com'

function sign(random, snVal, secret) {
  return crypto.createHash('md5').update(`${random}${snVal}${secret}`).digest('hex')
}

function makeRandom() {
  return crypto.randomBytes(16).toString('hex')
}

async function post(apiPath, body) {
  const random = makeRandom()
  const res = await fetch(`${baseUrl}/api/server/${apiPath}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      sn,
      random,
      sign: sign(random, sn, secretKey),
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
    },
    body: JSON.stringify(body),
  })
  const text = await res.text()
  try {
    return { status: res.status, data: JSON.parse(text) }
  } catch {
    return { status: res.status, preview: text.slice(0, 200) }
  }
}

const playerId = `test_${Date.now()}`
console.log('SN:', sn)
console.log('Base URL:', baseUrl)

const create = await post('create', { playerId, platType: 'pg', currency: 'BRL' })
console.log('create:', JSON.stringify(create))

const balance = await post('balance', { playerId, platType: 'pg', currency: 'BRL' })
console.log('balance:', JSON.stringify(balance))

const gameUrl = await post('gameUrl', {
  playerId,
  platType: 'pg',
  currency: 'BRL',
  gameType: '2',
  gameCode: '65',
  lang: 'pt',
  ingress: 'device2',
})
console.log('gameUrl:', JSON.stringify(gameUrl))
