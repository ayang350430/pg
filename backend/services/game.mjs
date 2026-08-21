import crypto from 'node:crypto'
import dns from 'node:dns/promises'
import http from 'node:http'
import https from 'node:https'
import { URL } from 'node:url'
import { config } from '../config.mjs'
import {
  resolveUserGameCurrency,
  usdtToGameCurrency,
  gameCurrencyToUsdt,
  currencyMeta,
} from './gameCurrency.mjs'

for (const key of ['HTTP_PROXY', 'HTTPS_PROXY', 'ALL_PROXY', 'http_proxy', 'https_proxy', 'all_proxy']) {
  delete process.env[key]
}
process.env.NO_PROXY = '*'

const PROXY_CANDIDATES = ['http://127.0.0.1:7897', 'http://127.0.0.1:7890', 'http://127.0.0.1:10809']

/** 星汇 S 线路：PGS/FCS/PPS/CQ9S/JDBS/JILIS/WGS/AGS */
export const PREFERRED_SYNC_CODES = ['PGS', 'FCS', 'PPS', 'CQ9S', 'JDBS', 'JILIS', 'WGS', 'AGS']

const LEGACY_TO_S = {
  PG: 'PGS',
  FC: 'FCS',
  PP: 'PPS',
  CQ9: 'CQ9S',
  JDB: 'JDBS',
  JILI: 'JILIS',
  WG: 'WGS',
  AG: 'AGS',
}

export const LEGACY_API_CODES = Object.keys(LEGACY_TO_S)

/** 对用户可见：不展示 PGS/FCS 等线路码，改用厂商名 */
const API_CODE_LABELS = {
  PGS: 'PG Soft',
  PG: 'PG Soft',
  FCS: 'FC',
  FC: 'FC',
  PPS: 'Pragmatic',
  PP: 'Pragmatic',
  CQ9S: 'CQ9',
  CQ9: 'CQ9',
  JDBS: 'JDB',
  JDB: 'JDB',
  JILIS: 'JILI',
  JILI: 'JILI',
  WGS: 'WG',
  WG: 'WG',
  AGS: 'AG',
  AG: 'AG',
}

export function apiCodeLabel(apiCode) {
  const raw = String(apiCode || '').trim()
  if (!raw || raw === '*') return '游戏'
  const code = normalizeApiCode(raw)
  return API_CODE_LABELS[code] || API_CODE_LABELS[raw.toUpperCase()] || '游戏'
}

/** 从面向用户的文案里去掉 PGS/FCS 等线路码 */
export function stripApiCodesFromMessage(message) {
  let msg = String(message || '')
  msg = msg.replace(/\b(PGS|FCS|PPS|CQ9S|JDBS|JILIS|WGS|AGS|PG|FC|PP|CQ9|JDB|JILI|WG|AG)\b\s*[：:：]?\s*/gi, '')
  msg = msg.replace(/（\s*）/g, '').replace(/\(\s*\)/g, '')
  msg = msg.replace(/^\s*[：:：\-—]\s*/, '').trim()
  return msg
}

const PROVIDER_API_CODE = {
  pg: 'PGS',
  pgs: 'PGS',
  jili: 'JILIS',
  jilis: 'JILIS',
  pp: 'PPS',
  pps: 'PPS',
  jdb: 'JDBS',
  jdbs: 'JDBS',
  cq9: 'CQ9S',
  cq9s: 'CQ9S',
  fc: 'FCS',
  fcs: 'FCS',
  ag: 'AGS',
  ags: 'AGS',
  lgd: 'LGD',
  booongo: 'BNG',
  evoplay: 'EVO',
  habanero: 'HABANERO',
  wg: 'WGS',
  wgs: 'WGS',
  db: 'DBTY',
  dbty: 'DBTY',
  dbdj: 'DBDJ',
  dbdz: 'DBDZ',
  dbby: 'DBBY',
}

export function normalizeApiCode(code) {
  const c = String(code || '').trim().toUpperCase()
  if (!c) return config.gameApi.defaultApiCode || 'PGS'
  return LEGACY_TO_S[c] || c
}

/** 种子数据 slug → 上游 gameCode（sync 前兜底，Fortune Tiger = 126） */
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

const FETCH_TIMEOUT_MS = 12000
const FETCH_TIMEOUT_LAUNCH_MS = 7000

function resolveFetchTimeout(options = {}) {
  if (options.timeoutMs) return options.timeoutMs
  if (options.launchFast) return FETCH_TIMEOUT_LAUNCH_MS
  return FETCH_TIMEOUT_MS
}

function gamePassword(username) {
  const { apiKey, account } = config.gameApi
  return crypto.createHash('md5').update(`${account}:${username}:${apiKey}`).digest('hex').slice(0, 16)
}

function formBody(fields) {
  const params = new URLSearchParams()
  for (const [k, v] of Object.entries(fields)) {
    if (v !== undefined && v !== null && v !== '') params.set(k, String(v))
  }
  return params
}

async function isLoopbackHost(hostname) {
  try {
    const records = await dns.lookup(hostname, { all: true })
    return records.length > 0 && records.every((r) => r.address === '127.0.0.1' || r.address === '::1')
  } catch {
    return false
  }
}

function proxyPortOpen(proxyUrl) {
  return new Promise((resolve) => {
    try {
      const u = new URL(proxyUrl)
      const req = http.request({
        host: u.hostname,
        port: u.port || 80,
        method: 'GET',
        path: '/',
        timeout: 800,
      }, () => resolve(true))
      req.on('timeout', () => { req.destroy(); resolve(false) })
      req.on('error', () => resolve(false))
      req.end()
    } catch {
      resolve(false)
    }
  })
}

async function pickProxyUrl() {
  // 仅当代理端口真的开着才用；生产东京机不要走 127.0.0.1:7897
  if (config.gameApi.proxy) {
    if (await proxyPortOpen(config.gameApi.proxy)) return config.gameApi.proxy
    console.warn('[game-api] proxy unreachable, fallback direct:', config.gameApi.proxy)
  }
  for (const url of PROXY_CANDIDATES) {
    if (await proxyPortOpen(url)) return url
  }
  return ''
}

function httpsPostViaProxy(url, body, proxyUrl, timeoutMs) {
  return new Promise((resolve, reject) => {
    const target = new URL(url)
    const proxy = new URL(proxyUrl)
    const timer = setTimeout(() => reject(new Error('timeout')), timeoutMs)

    const connectReq = http.request({
      host: proxy.hostname,
      port: proxy.port || 80,
      method: 'CONNECT',
      path: `${target.hostname}:443`,
    })
    connectReq.on('error', (err) => {
      clearTimeout(timer)
      reject(err)
    })
    connectReq.on('connect', (res, socket) => {
      if (res.statusCode !== 200) {
        clearTimeout(timer)
        socket.destroy()
        reject(new Error(`proxy CONNECT ${res.statusCode}`))
        return
      }
      const payloadStr = formBody(body).toString()
      const req = https.request({
        host: target.hostname,
        path: target.pathname + target.search,
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'Content-Length': Buffer.byteLength(payloadStr),
          Host: target.hostname,
        },
        socket,
        agent: false,
        servername: target.hostname,
      }, (response) => {
        clearTimeout(timer)
        const chunks = []
        response.on('data', (c) => chunks.push(c))
        response.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
      })
      req.on('error', (err) => {
        clearTimeout(timer)
        reject(err)
      })
      req.write(payloadStr)
      req.end()
    })
    connectReq.end()
  })
}

async function httpPost(url, body, timeoutMs) {
  const payload = formBody(body)
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: payload,
      signal: controller.signal,
    })
    return await res.text()
  } finally {
    clearTimeout(timer)
  }
}

async function requestLey(path, fields, options = {}) {
  const timeoutMs = resolveFetchTimeout(options)
  const { baseUrl } = config.gameApi
  const url = `${baseUrl}/ley/${path}`
  const hostname = new URL(baseUrl).hostname
  const loopback = await isLoopbackHost(hostname)
  const proxyUrl = loopback ? await pickProxyUrl() : (config.gameApi.proxy || '')

  if (proxyUrl) {
    return httpsPostViaProxy(url, { account: config.gameApi.account, api_key: config.gameApi.apiKey, ...fields }, proxyUrl, timeoutMs)
  }
  return httpPost(url, { account: config.gameApi.account, api_key: config.gameApi.apiKey, ...fields }, timeoutMs)
}

export async function leyPost(path, fields, options = {}) {
  const { account, apiKey, enabled } = config.gameApi
  if (!enabled || !account || !apiKey) return null

  try {
    const text = await requestLey(path, fields, options)
    try {
      return JSON.parse(text)
    } catch {
      return { Code: -1, Message: text.slice(0, 200) }
    }
  } catch (err) {
    const raw = err.name === 'AbortError' ? 'timeout' : (err.message || 'network')
    const msg = /fetch failed|ECONNREFUSED|ENOTFOUND|ETIMEDOUT|timeout|network|CONNECT/i.test(raw)
      ? '游戏接口连接失败，请检查服务器出口 IP 是否已加白名单（本机开发可设置 GAME_API_PROXY=http://127.0.0.1:7897）'
      : raw
    return { Code: -1, Message: msg }
  }
}

function ok(res) {
  return res && Number(res.Code) === 0
}

export function resolveApiCode(provider, explicit) {
  if (explicit) return normalizeApiCode(explicit)
  const fromProvider = PROVIDER_API_CODE[String(provider || '').toLowerCase()]
  return normalizeApiCode(fromProvider || config.gameApi.defaultApiCode || 'PGS')
}

export function resolveLaunchIp(req) {
  if (config.gameApi.launchIp) return config.gameApi.launchIp
  const forwarded = String(req.headers['x-forwarded-for'] || '').split(',')[0]?.trim()
  let ip = forwarded || req.socket?.remoteAddress || req.ip || ''
  ip = ip.replace(/^::ffff:/, '')
  if (!ip || ip === '127.0.0.1' || ip === '::1' || /^192\.168\.|^10\.|^172\.(1[6-9]|2\d|3[01])\./.test(ip)) {
    return ''
  }
  return ip
}

export function resolveGameCode(gameId, explicit, provider) {
  if (explicit) return String(explicit)
  const id = String(gameId || '')
  const fromSlug = id.match(/^(?:pg|jdb|wg|db|jili|pp|cq9)-(\d+)$/i)
  if (fromSlug) return fromSlug[1]
  if (SEED_GAME_CODES[id]) return SEED_GAME_CODES[id]
  if (provider === 'pg' && /^\d+$/.test(id)) return id
  return null
}

export async function ensureGameMember(username, apiCode, options = {}) {
  const password = gamePassword(username)
  const currency = options.currency || config.gameApi.currency
  const res = await leyPost('register', {
    username,
    password,
    api_code: apiCode,
    currency,
  }, options)
  if (ok(res)) return { password, created: true }
  const msg = String(res?.Message || '')
  if (msg.includes('已存在') || msg.includes('exist')) return { password, created: false }
  if (Number(res?.Code) === 0) return { password, created: false }
  return { password, error: msg || 'register failed' }
}

/** 启动游戏，返回 { url } 或 { error } */
export async function launchGameUrl(username, options = {}) {
  if (!config.gameApi.enabled) return { error: '游戏接口未启用' }

  const apiCode = resolveApiCode(options.provider, options.apiCode)
  const gameCode = resolveGameCode(options.gameId, options.gameCode, options.provider)
  const gameType = options.gameType || '3'
  if (!gameCode) {
    return { error: '游戏编码缺失，请在服务器执行 npm run sync:games 同步子游戏' }
  }

  const currency = options.currency || config.gameApi.currency
  const { password, error } = await ensureGameMember(username, apiCode, { launchFast: true, currency })
  if (error) return { error: error || '游戏账号注册失败' }

  const payload = {
    username,
    password,
    api_code: apiCode,
    gameType,
    gameCode,
    currency,
    lang: options.lang || (currency === 'CNY' || currency === 'HKD' ? 'zh' : 'en'),
  }
  if (options.ip) payload.ip = options.ip
  if (options.returnUrl) payload.returnUrl = options.returnUrl
  const res = await leyPost('login', payload, { launchFast: true })

  if (!ok(res)) {
    return { error: res?.Message || res?.message || '游戏登录失败' }
  }
  const url = res?.Data?.url || res?.Data?.Url || null
  if (!url) return { error: '游戏地址为空' }
  return { url }
}

/** 查询游戏平台余额 */
export async function syncGameWallet(username, apiCode, currency, options = {}) {
  if (!config.gameApi.enabled) return null
  const code = normalizeApiCode(apiCode || config.gameApi.defaultApiCode)
  const cur = currency || config.gameApi.currency
  const password = gamePassword(username)
  const res = await leyPost('balance', {
    username,
    password,
    api_code: code,
    currency: cur,
  }, options)
  if (!ok(res)) return null
  return Number(res?.Data?.balance ?? res?.Data?.Balance ?? 0)
}

/** 将本地已分配的游戏余额同步到指定上游接口（启动/刷新前调用） */
export async function ensureGameFunds(username, apiCode, localGameBalance = 0) {
  const code = normalizeApiCode(apiCode || config.gameApi.defaultApiCode)
  const local = Math.floor(Number(localGameBalance) || 0)
  const upstreamRaw = await syncGameWallet(username, code)
  if (upstreamRaw === null) {
    return { upstream: null, reconciled: 0, syncFailed: true }
  }
  const upstream = Math.floor(upstreamRaw)
  const pending = local - upstream
  if (pending <= 0) return { upstream, reconciled: 0 }

  const r = await depositToGame(username, pending, code, makeTransferNo())
  if (r) {
    const after = await syncGameWallet(username, code)
    return { upstream: after != null ? after : upstream + pending, reconciled: 0 }
  }

  return {
    upstream,
    reconciled: pending,
    error: `有 ${pending} USDT 未能转入游戏（商户额度不足），已退回主钱包`,
  }
}

/** 汇总上游余额；默认只查当前默认线路，避免 8 家全扫导致频繁「查不到」 */
export async function sumUpstreamBalances(username, options = {}) {
  if (!config.gameApi.enabled) return { total: 0, syncFailed: false }

  const all = options.all === true
  const codes = [...new Set([
    normalizeApiCode(options.preferredCode || config.gameApi.defaultApiCode),
    ...(all ? (config.gameApi.syncCodes || []).map((c) => normalizeApiCode(c)) : []),
  ])]
  let total = 0
  let syncFailed = false
  let queriedOk = false

  for (const code of codes) {
    const upstream = await syncGameWallet(username, code, options.currency)
    if (upstream === null) syncFailed = true
    else {
      queriedOk = true
      if (upstream > 0) total += upstream
    }
  }

  // 至少有一条线路查通时，不算整体查询失败（避免误弹白名单提示）
  return { total: Math.round(total * 100) / 100, syncFailed: syncFailed && !queriedOk }
}

/** 同步余额：默认只读本地库；recoverStale=true 时才主动从 PG 回收 */
export async function reconcileGameWallet(user, _apiCode, options = {}) {
  const recoverStale = options.recoverStale === true
  let balance = Number(user.balance) || 0
  let localGame = Number(user.gameBalance) || 0
  let notice = ''
  let dbPatch = null

  if (!config.gameApi.enabled) {
    return {
      balance,
      gameBalance: localGame,
      localGameBalance: localGame,
      inPlayBalance: 0,
      notice,
      syncFailed: false,
      dbPatch: null,
    }
  }

  const code = normalizeApiCode(config.gameApi.defaultApiCode)
  if (recoverStale) {
    const legacy = await recoverLegacyBrlBalance(user.username, code)
    if (legacy > 0) {
      localGame += legacy
      notice = `已回收旧 BRL 线路余额 ${legacy} USDT 至游戏钱包`
      dbPatch = { gameBalance: localGame, balance: 0 }
    }
  }

  const { total: inPlay, syncFailed } = await sumUpstreamBalances(user.username, {
    preferredCode: code,
    all: false,
    currency: await resolveUserGameCurrency(user),
  })

  if (recoverStale && inPlay >= 0.01) {
    const rec = await recoverProviderToGameWallet({ ...user, balance, gameBalance: localGame }, code)
    if (rec.ok) {
      localGame = rec.gameBalance
      dbPatch = { ...(dbPatch || {}), gameBalance: localGame }
      if ((rec.recovered || 0) > 0) {
        notice = notice || `已从 PG 回收 ${rec.recovered} USDT 至游戏钱包`
      }
    } else {
      // 回收失败不把硬错误刷到首页，交给后台队列重试
      if (rec.error && !/无法查询|白名单|连接失败/i.test(String(rec.error))) {
        notice = '游戏余额回收中，请稍后刷新'
      } else if ((rec.upstreamRemaining || 0) >= 0.01) {
        notice = '游戏余额回收中，请稍后刷新'
      }
      if (rec.persistGameBalance && (rec.gameBalance || 0) >= 0.01) {
        const persisted = money2(rec.gameBalance)
        // PG 回收失败时勿用上游余额覆盖更高的本地游戏钱包（例如刚划转后）
        if (persisted > localGame) {
          localGame = persisted
          dbPatch = { ...(dbPatch || {}), gameBalance: localGame }
        }
      }
    }
  }

  return {
    balance: localGame,
    gameBalance: localGame,
    localGameBalance: localGame,
    inPlayBalance: recoverStale ? 0 : inPlay,
    notice,
    syncFailed,
    dbPatch,
  }
}

function money2(n) {
  return Math.round(Number(n) * 100) / 100
}

/** 进游只向上游转整数 USDT；小数留在本地游戏钱包或扫回主钱包 */
function resolveEnterUpstreamAmount(gameBalance) {
  const total = money2(gameBalance)
  const upstream = Math.floor(total)
  const fraction = money2(total - upstream)
  return { total, upstream, fraction }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

const MAX_DEPOSIT_PROBE_ITER = 3

function shouldSkipDepositProbe(message) {
  const msg = String(message || '')
  return /白名单|whitelist|连接|timeout|network|fetch|连接失败|接口/i.test(msg)
}

function isQuotaDepositError(message) {
  const msg = String(message || '')
  return /额度|quota|商户|merchant|代理|credit limit|额度不足|insufficient.*merchant|merchant.*balance/i.test(msg)
}

/** 查询上游余额，结算后可能延迟到账，重试几次 */
async function readUpstreamBalance(username, apiCode, { retries = 4, delayMs = 700, leyOptions = {}, currency } = {}) {
  let last = null
  let sawZero = false
  for (let i = 0; i < retries; i++) {
    const raw = await syncGameWallet(username, apiCode, currency, leyOptions)
    if (raw !== null) {
      last = money2(raw)
      if (last < 0.01) sawZero = true
      if (last >= 0.01) return last
    }
    if (i < retries - 1) await sleep(delayMs)
  }
  // 明确读到 0 与「接口失败(null)」分开：0 表示真没钱
  if (last !== null) return last
  return sawZero ? 0 : null
}

/**
 * 上分后核对上游是否到账。星汇偶发 Code=0 但余额仍为 0，必须拦在开游戏前。
 */
async function confirmUpstreamFunds(username, apiCode, expectAmount, options = {}) {
  const expect = money2(Math.floor(expectAmount))
  if (expect < 0.01) return { ok: true, upstream: 0 }
  const code = normalizeApiCode(apiCode || config.gameApi.defaultApiCode)
  const retries = options.retries ?? (String(code).includes('CQ9') ? 8 : 5)
  const delayMs = options.delayMs ?? (String(code).includes('CQ9') ? 800 : 600)
  let last = null
  for (let i = 0; i < retries; i++) {
    const raw = await syncGameWallet(username, apiCode, options.currency, { launchFast: true })
    if (raw !== null) {
      last = money2(raw)
      if (last + 0.02 >= expect) return { ok: true, upstream: last }
    }
    if (i < retries - 1) await sleep(delayMs)
  }
  return { ok: false, upstream: last }
}

/** 上分未到账 / 无效小数上分：先提回上游，确认抽空后再退本地，避免双加 */
async function refundFailedEnterDeposit(user, apiCode, {
  uniqueId,
  toDeposit,
  toDepositUsdt,
  currency,
}) {
  const code = normalizeApiCode(apiCode)
  const gameCurrency = currency || await resolveUserGameCurrency(user)
  const { creditGameRecovery, setGameInPlay } = await import('./wallet.mjs')
  let remaining = null
  let withdrawnUsdt = 0
  try {
    const wd = await withdrawUpstreamToMerchant(user, code, {
      skipCredit: true,
      balanceRetries: 3,
      balanceDelayMs: 400,
      currency: gameCurrency,
    })
    remaining = wd.upstreamRemaining
    withdrawnUsdt = money2(wd.withdrawn || 0)
  } catch (err) {
    console.warn('[enter] refund withdraw', err?.message || err)
  }
  const refundUsdt = toDepositUsdt != null
    ? money2(toDepositUsdt)
    : await gameCurrencyToUsdt(toDeposit, gameCurrency)
  const leftover = remaining == null ? null : money2(remaining)
  const upstreamClear = leftover !== null && Math.floor(leftover) < 1

  if (!user.id || refundUsdt < 0.01) return

  if (!upstreamClear) {
    if (withdrawnUsdt >= 0.01) {
      const rbId = `${String(uniqueId || 'rb').slice(0, 55)}:rb`
      await creditGameRecovery(user.id, withdrawnUsdt, {
        clearInPlay: false,
        allowDuringInPlay: true,
        uniqueId: rbId,
        remark: `进游上分失败已提回 (${withdrawnUsdt} USDT)`,
      })
    }
    try {
      const { scheduleUpstreamRecovery } = await import('./recoveryQueue.mjs')
      scheduleUpstreamRecovery(user.id, code)
    } catch { /* ignore */ }
    console.warn('[enter] refund pending upstream', user.username, { leftover, withdrawnUsdt })
    return
  }

  const rbId = `${String(uniqueId || 'rb').slice(0, 55)}:rb`
  await creditGameRecovery(user.id, refundUsdt, {
    clearInPlay: true,
    allowDuringInPlay: true,
    uniqueId: rbId,
    remark: `进游上分未到账退回 (${toDeposit} ${gameCurrency})`,
  })
  try {
    await setGameInPlay(user.id, 0)
  } catch { /* ignore */ }
}

/** 从上游提款（outbox）；可选 skipCredit 不写本地余额（本局已先按读数结算时） */
async function withdrawUpstreamToMerchant(user, apiCode, options = {}) {
  const code = normalizeApiCode(apiCode || config.gameApi.defaultApiCode)
  const skipCredit = options.skipCredit === true
  const gameCurrency = options.currency || await resolveUserGameCurrency(user)
  const hint = options.amountHint != null ? money2(options.amountHint) : null

  let pgBalance = hint
  if (pgBalance === null) {
    const upstreamRaw = await readUpstreamBalance(user.username, code, {
      retries: options.balanceRetries ?? 4,
      delayMs: options.balanceDelayMs ?? 700,
      currency: gameCurrency,
    })
    if (upstreamRaw === null) {
      return {
        ok: false,
        error: '无法查询游戏余额，请确认服务器 IP 已加星汇白名单',
        withdrawn: 0,
        upstreamRemaining: null,
      }
    }
    pgBalance = money2(upstreamRaw)
  }

  if (pgBalance < 0.01) {
    return { ok: true, withdrawn: 0, upstreamRemaining: 0 }
  }

  // 上游只回收整数：小数先留着，等下次查询到整数（或整数部分>=1）再收
  const intAmt = Math.floor(pgBalance)
  const frac = money2(pgBalance - intAmt)
  if (intAmt < 1) {
    return { ok: true, withdrawn: 0, upstreamRemaining: pgBalance, dust: true }
  }

  const { beginTransferOutbox, markTransferUpstream, markTransferCredited } = await import('./transferOutbox.mjs')
  const { creditGameRecovery } = await import('./wallet.mjs')

  const transferNo = makeTransferNo()
  await beginTransferOutbox({
    transferNo,
    userId: user.id,
    username: user.username,
    apiCode: code,
    direction: 'withdraw',
    amount: intAmt,
  })

  const tryWd = await withdrawFromGameDetailed(user.username, intAmt, code, transferNo, { currency: gameCurrency })
  if (!tryWd.ok) {
    await markTransferUpstream(transferNo, false, tryWd.message || 'int withdraw failed')
    return {
      ok: false,
      error: formatWithdrawError(tryWd.message, code),
      withdrawn: 0,
      upstreamRemaining: pgBalance,
    }
  }

  const withdrawn = tryWd.amount
  await markTransferUpstream(transferNo, true, '', { credited: skipCredit })

  if (!skipCredit && withdrawn >= 1 && user.id) {
    try {
      const usdtCredit = await gameCurrencyToUsdt(withdrawn, gameCurrency)
      const credited = await creditGameRecovery(user.id, usdtCredit, {
        uniqueId: String(transferNo).slice(0, 58),
        remark: `上游提回至游戏钱包 (${withdrawn} ${gameCurrency})`,
      })
      await markTransferCredited(transferNo)
      return {
        ok: true,
        withdrawn: usdtCredit,
        withdrawnDisplay: withdrawn,
        // 小数残留不强制清零，留给后续整数回收
        upstreamRemaining: frac,
        dust: frac >= 0.01,
        gameBalance: money2(credited.gameBalance),
        gameCurrency,
      }
    } catch (err) {
      console.warn('[recover] credit after withdraw', err?.message || err)
    }
  } else if (skipCredit) {
    await markTransferCredited(transferNo)
  }

  const after = await syncGameWallet(user.username, code, gameCurrency)
  const remaining = after === null ? null : money2(after)

  // 仍有可抽整数 → 失败重试；仅剩小数 → 成功（dust）
  if (remaining !== null && Math.floor(remaining) >= 1) {
    return {
      ok: false,
      error: `上游仍有 ${remaining} ${gameCurrency} 未回收，请稍后重试`,
      withdrawn,
      upstreamRemaining: remaining,
    }
  }

  return {
    ok: true,
    withdrawn,
    upstreamRemaining: remaining ?? frac,
    dust: money2(remaining ?? frac) >= 0.01,
  }
}

/** 从指定游戏接口回收余额：上游提回成功后立刻落库（outbox + 增量入账） */
export async function recoverProviderToGameWallet(user, apiCode, options = {}) {
  const balance = money2(user.balance)
  let gameBalance = money2(user.gameBalance)
  if (!config.gameApi.enabled) {
    return { ok: true, recovered: 0, balance, gameBalance, upstreamRemaining: 0, alreadyCredited: true }
  }

  const code = normalizeApiCode(apiCode || config.gameApi.defaultApiCode)
  // 对局中禁止 recover 入账，统一由 settleGameExit 入账，避免双加（以库内 game_in_play 为准）
  let inPlay = money2(user.gameInPlay || 0)
  if (user?.id) {
    try {
      const { findUser } = await import('./users.mjs')
      const fresh = await findUser(user.id)
      if (fresh) inPlay = money2(fresh.gameInPlay || 0)
    } catch { /* keep caller snapshot */ }
  }
  const skipCredit = options.skipCredit === true || inPlay >= 0.01
  const gameCurrency = await resolveUserGameCurrency(user, options.currency)

  const upstreamRaw = await readUpstreamBalance(user.username, code, {
    retries: options.balanceRetries ?? 4,
    delayMs: options.balanceDelayMs ?? 700,
    currency: gameCurrency,
  })
  if (upstreamRaw === null) {
    return {
      ok: false,
      error: '无法查询游戏余额，请确认服务器 IP 已加星汇白名单',
      recovered: 0,
      balance,
      gameBalance,
      upstreamRemaining: null,
      alreadyCredited: true,
    }
  }

  const pgBalance = money2(upstreamRaw)
  if (pgBalance < 0.01) {
    return { ok: true, recovered: 0, balance, gameBalance, upstreamRemaining: 0, alreadyCredited: true }
  }

  const wd = await withdrawUpstreamToMerchant(user, code, {
    skipCredit,
    amountHint: pgBalance,
    currency: gameCurrency,
  })

  gameBalance = money2(user.gameBalance)
  if (!skipCredit && wd.withdrawn >= 0.01) {
    gameBalance = wd.gameBalance != null ? money2(wd.gameBalance) : money2(gameBalance + wd.withdrawn)
  }

  const recovered = skipCredit ? 0 : money2(wd.withdrawn || 0)
  const alreadyCredited = skipCredit || recovered >= 0.01

  if (!wd.ok) {
    return {
      ok: false,
      error: wd.error || formatWithdrawError('', code),
      recovered,
      balance,
      gameBalance,
      upstreamRemaining: wd.upstreamRemaining ?? pgBalance,
      persistGameBalance: false,
      alreadyCredited,
    }
  }

  return {
    ok: true,
    recovered,
    balance,
    gameBalance,
    upstreamRemaining: wd.upstreamRemaining ?? 0,
    alreadyCredited,
    dust: wd.dust === true,
  }
}

function formatWithdrawError(message, apiCode) {
  const msg = stripApiCodesFromMessage(String(message || '').trim())
  const brand = apiCodeLabel(apiCode)
  if (!msg || msg === 'withdraw failed') {
    return `从${brand}回收失败，已安排后台重试`
  }
  if (/白名单|whitelist|连接|timeout|network|fetch/i.test(msg)) {
    return `回收失败：${msg}`
  }
  return `从${brand}回收失败：${msg}，已安排后台重试`
}

function formatDepositError(message, apiCode) {
  const msg = stripApiCodesFromMessage(String(message || '').trim())
  const brand = apiCodeLabel(apiCode)
  if (!msg || msg === 'deposit failed') {
    return `转入${brand}失败：请检查星汇商户额度或 API 白名单`
  }
  if (isQuotaDepositError(msg)) {
    return `转入${brand}失败：星汇商户在该线路额度不足，请联系运营在星汇后台充值/转换额度（需与当前游戏线 CNY/HKD/USD 一致）。您的余额仍保留在游戏钱包`
  }
  if (/白名单|whitelist|连接|timeout|network|fetch/i.test(msg)) {
    return `转入游戏失败：${msg}`
  }
  return `转入${brand}失败：${msg}，余额已保留在游戏钱包`
}

/** 探测商户可转入上限（支持小于 1 USDT 的小数金额） */
async function findMaxDepositable(username, maxAmount, apiCode) {
  const code = normalizeApiCode(apiCode || config.gameApi.defaultApiCode)
  const cap = money2(maxAmount)
  if (cap < 0.01) return { amount: 0, lastError: 'amount_too_small' }
  const fast = { launchFast: true }

  const full = await depositToGameDetailed(username, cap, code, makeTransferNo(), fast)
  if (full.ok) return { amount: cap, lastError: '' }

  let lastError = full.message || ''
  if (shouldSkipDepositProbe(lastError)) {
    return { amount: 0, lastError }
  }
  if (!isQuotaDepositError(lastError)) {
    return { amount: 0, lastError }
  }

  const capCents = Math.round(cap * 100)
  if (capCents < 1) return { amount: 0, lastError }

  let lo = 0
  let hi = capCents
  let best = 0
  let iterations = 0

  while (lo <= hi && iterations < MAX_DEPOSIT_PROBE_ITER) {
    iterations += 1
    const mid = Math.floor((lo + hi) / 2)
    if (mid <= 0) break
    const r = await depositToGameDetailed(username, mid / 100, code, makeTransferNo(), fast)
    if (r.ok) {
      best = mid
      const wd = await withdrawFromGame(username, mid / 100, code, makeTransferNo(), fast)
      if (!wd) {
        // 探测上分已到上游但未能提回：停止继续探测，避免重复上分；额度按已在上游金额返回
        const stuck = money2(mid / 100)
        console.warn('[probe] test deposit stuck upstream', username, code, stuck)
        return { amount: stuck, lastError: '', stuckUpstream: true }
      }
      lo = mid + 1
    } else {
      lastError = r.message || lastError
      if (shouldSkipDepositProbe(lastError)) break
      hi = mid - 1
    }
  }

  if (best <= 0) return { amount: 0, lastError }
  const final = await depositToGameDetailed(username, best / 100, code, makeTransferNo(), fast)
  return final.ok
    ? { amount: money2(best / 100), lastError: '' }
    : { amount: 0, lastError: final.message || lastError }
}

const ENTER_BLOCK_UNSETTLED = '上一局资金尚未回收完成，请稍后再进入其他游戏'
/** 上游只收整数；整数部分>=1 才拦截，纯小数残留不拦 */
const VENDOR_MIN_WITHDRAW = 1

/**
 * 进下一款游戏前：必须先结算完上一局（game_in_play 清零 + 上游无残留）。
 * 未收净则硬拦截，避免双开导致金额错乱。
 */
export async function ensureSettledBeforeEnter(user, preferredApiCode) {
  if (!config.gameApi.enabled || !user?.id) {
    return { ok: true, user }
  }

  const { findUser } = await import('./users.mjs')
  const { settleGameExit } = await import('./wallet.mjs')
  const preferred = normalizeApiCode(preferredApiCode || config.gameApi.defaultApiCode)
  let u = (await findUser(user.id)) || user

  // 遍历所有线路，回收余额到游戏钱包
  const trySettleLockedSession = async (apiCode) => {
    const fresh = (await findUser(u.id)) || u
    if (money2(fresh.gameInPlay) < 0.01) return true
    const sessionResult = await exitGameSession(fresh, apiCode, { quick: true })
    if (sessionResult.sessionSettled || sessionResult.ok) {
      await settleGameExit(fresh.id, {
        gameInPlay: sessionResult.sessionSettled ? 0 : (sessionResult.gameInPlay ?? fresh.gameInPlay ?? 0),
        recovered: sessionResult.creditAmount ?? sessionResult.recovered ?? 0,
        pnl: sessionResult.pnl || 0,
        sessionBaseline: sessionResult.sessionBaseline ?? fresh.gameInPlay ?? 0,
        uniqueId: `${fresh.id}:gate:${apiCode}:${Date.now()}`.slice(0, 58),
      })
    } else if (sessionResult.needsWithdrawRetry || sessionResult.needsRetry) {
      try {
        const { scheduleUpstreamRecovery } = await import('./recoveryQueue.mjs')
        scheduleUpstreamRecovery(fresh.id, apiCode)
        scheduleUpstreamRecovery(fresh.id, '*')
      } catch { /* ignore */ }
    }
    u = (await findUser(u.id)) || fresh
    return money2(u.gameInPlay) < 0.01
  }

  // 1) 上一局仍锁定：按目标线路 / 默认线路尝试结算
  if (money2(u.gameInPlay) >= 0.01) {
    const settleCodes = [...new Set([
      preferred,
      normalizeApiCode(config.gameApi.defaultApiCode),
    ])]
    for (const c of settleCodes) {
      if (await trySettleLockedSession(c)) break
    }
  }

  u = (await findUser(u.id)) || u
  if (money2(u.gameInPlay) >= 0.01) {
    try {
      const { scheduleUpstreamRecovery } = await import('./recoveryQueue.mjs')
      scheduleUpstreamRecovery(u.id, preferred)
      scheduleUpstreamRecovery(u.id, '*')
    } catch { /* ignore */ }
    console.warn('[enter-gate] blocked game_in_play', u.id, u.username, u.gameInPlay)
    return {
      ok: false,
      error: ENTER_BLOCK_UNSETTLED,
      user: u,
      gameInPlay: money2(u.gameInPlay),
    }
  }

  // 2) 只快扫当前/默认线路；其它厂商交给后台回收队列，避免 8 家串行把进游卡死十几秒
  try {
    const { sweepUpstreamBeforeEnter } = await import('./recoveryQueue.mjs')
    const swept = await sweepUpstreamBeforeEnter(u, preferred, { fast: true })
    u = {
      ...u,
      balance: money2(swept.balance),
      gameBalance: money2(swept.gameBalance),
    }
  } catch (err) {
    console.warn('[enter-gate] sweep', err?.message || err)
  }

  u = (await findUser(u.id)) || u
  const currency = await resolveUserGameCurrency(u)
  const { total: upstreamLeft, syncFailed } = await sumUpstreamBalances(u.username, {
    preferredCode: preferred,
    all: false,
    currency,
  })

  // 上游仅整数可回收：有可抽整数才拦截；纯小数放行
  if (Math.floor(money2(upstreamLeft)) >= VENDOR_MIN_WITHDRAW) {
    try {
      const { scheduleUpstreamRecovery } = await import('./recoveryQueue.mjs')
      scheduleUpstreamRecovery(u.id, '*')
    } catch { /* ignore */ }
    console.warn('[enter-gate] blocked upstream residual', u.id, u.username, upstreamLeft)
    return {
      ok: false,
      error: ENTER_BLOCK_UNSETTLED,
      user: u,
      upstreamLeft: money2(upstreamLeft),
    }
  }

  // 仅小数残留：不拦截，等上游余额出现整数后再回收
  if (money2(upstreamLeft) >= 0.01) {
    console.info('[enter-gate] allow with fractional residual', u.id, u.username, upstreamLeft)
  }

  if (syncFailed) {
    // 查不通时宁可不进，避免带着不明上游余额开下一局
    try {
      const { scheduleUpstreamRecovery } = await import('./recoveryQueue.mjs')
      scheduleUpstreamRecovery(u.id, '*')
    } catch { /* ignore */ }
    return {
      ok: false,
      error: '无法确认上一局资金是否已回收，请稍后重试',
      user: u,
    }
  }

  return { ok: true, user: u }
}

/** 进入游戏：先扣本地再上分上游（debit-first + outbox），失败退回本地 */
export async function enterGameSession(user, apiCode, options = {}) {
  let gameBalance = money2(user.gameBalance)
  const balance = gameBalance
  const code = normalizeApiCode(apiCode || config.gameApi.defaultApiCode)
  const uniqueId = options.uniqueId ? String(options.uniqueId).slice(0, 58) : ''
  const gameCurrency = await resolveUserGameCurrency(user, options.currency)
  const curMeta = currencyMeta(gameCurrency)

  if (!config.gameApi.enabled) {
    return { ok: true, deposited: 0, refunded: 0, balance, gameBalance, notice: '', localApplied: true, gameCurrency }
  }

  // 上一局未回收干净 → 禁止进入第二款（或任何新局）
  try {
    const gate = await ensureSettledBeforeEnter(user, code)
    if (!gate.ok) {
      const gUser = gate.user || user
      return {
        ok: false,
        error: gate.error || ENTER_BLOCK_UNSETTLED,
        balance: money2(gUser.gameBalance),
        gameBalance: money2(gUser.gameBalance),
        deposited: 0,
        refunded: 0,
        sessionStake: 0,
        gameInPlay: money2(gUser.gameInPlay || 0),
        localApplied: true,
        gameCurrency,
        blockedUnsettled: true,
      }
    }
    user = gate.user || user
    gameBalance = money2(user.gameBalance)
  } catch (err) {
    console.warn('[enter] settle-gate', err?.message || err)
    return {
      ok: false,
      error: ENTER_BLOCK_UNSETTLED,
      balance: money2(user.gameBalance),
      gameBalance: money2(user.gameBalance),
      deposited: 0,
      refunded: 0,
      sessionStake: 0,
      gameInPlay: money2(user.gameInPlay || 0),
      localApplied: true,
      gameCurrency,
      blockedUnsettled: true,
    }
  }

  if (user.id) {
    const { sweepGameFractionToMain } = await import('./wallet.mjs')
    try {
      const swept = await sweepGameFractionToMain(user.id, `${uniqueId || 'enter'}:sw`.slice(0, 58))
      if (swept.swept > 0) {
        user = { ...user, balance: swept.balance, gameBalance: swept.gameBalance }
        gameBalance = money2(swept.gameBalance)
      }
    } catch (err) {
      console.warn('[enter] sweep fraction', err?.message || err)
    }
  }

  gameBalance = money2(user.gameBalance ?? gameBalance)
  const gameBalanceBeforeEnter = money2(gameBalance)
  let usdtDebited = 0
  const displayGameBalance = await usdtToGameCurrency(gameBalance, gameCurrency)
  let { upstream: upstreamDeposit, fraction: pendingFraction } = resolveEnterUpstreamAmount(displayGameBalance)
  if (pendingFraction >= 0.01 && user.id) {
    try {
      const { sweepGameFractionToMain } = await import('./wallet.mjs')
      const swept = await sweepGameFractionToMain(
        user.id,
        `${uniqueId || 'enter'}:fx:${Date.now()}`.slice(0, 58),
      )
      user = { ...user, balance: swept.balance, gameBalance: swept.gameBalance }
      gameBalance = money2(swept.gameBalance)
      ;({ upstream: upstreamDeposit, fraction: pendingFraction } = resolveEnterUpstreamAmount(
        await usdtToGameCurrency(gameBalance, gameCurrency),
      ))
    } catch (err) {
      console.warn('[enter] sweep pending fraction', err?.message || err)
    }
  }

  // 上游余额不足：禁止进入游戏
  if (upstreamDeposit < 1) {
    return {
      ok: false,
      error: `余额不足，请先充值（至少 1 ${curMeta.unit}）`,
      balance,
      gameBalance,
      deposited: 0,
      refunded: 0,
      sessionStake: 0,
      gameInPlay: 0,
      localApplied: true,
      gameCurrency,
    }
  }

  // 进入游戏：先扣本地再上分上游（debit-first + outbox），失败退回本地
  let activeUniqueId = uniqueId
  const toDepositInitial = upstreamDeposit
  let toDeposit = toDepositInitial
  const usdtStakeInitial = await gameCurrencyToUsdt(toDepositInitial, gameCurrency)
  const localFractionHeld = money2(gameBalance - usdtStakeInitial)
  let localDebited = false
  const displayToUsdt = (displayAmt) => gameCurrencyToUsdt(displayAmt, gameCurrency)
  const { applyGameSessionStart, creditGameRecovery, setGameInPlay } = await import('./wallet.mjs')
  const { beginTransferOutbox, markTransferUpstream, markTransferCredited } = await import('./transferOutbox.mjs')

  if (activeUniqueId && user.id) {
    let debit = await applyGameSessionStart(user.id, {
      gameInPlay: usdtStakeInitial,
      deposited: usdtStakeInitial,
      refunded: 0,
      uniqueId: activeUniqueId,
    })

    if (debit.duplicate) {
      const inPlayUsdt = money2(debit.gameInPlay || 0)
      const inPlayDisplay = Math.floor(await usdtToGameCurrency(inPlayUsdt, gameCurrency))
      const localNow = money2(debit.gameBalance || 0)

      if (inPlayDisplay >= 1) {
        const upstream = await readUpstreamBalance(user.username, code, {
          retries: 3,
          delayMs: 500,
          leyOptions: { launchFast: true },
          currency: gameCurrency,
        })
        if (upstream !== null && upstream + 0.02 >= inPlayDisplay) {
          return {
            ok: true,
            deposited: inPlayDisplay,
            refunded: localNow,
            balance: money2(debit.balance),
            gameBalance: localNow,
            sessionStake: inPlayDisplay,
            gameInPlay: inPlayUsdt,
            notice: '',
            localApplied: true,
            duplicate: true,
            gameCurrency,
          }
        }
        // 本地已扣款：禁止同 uniqueId 再次上分，延长确认窗口后判定
        const landed = await confirmUpstreamFunds(user.username, code, inPlayDisplay, {
          currency: gameCurrency,
          retries: 8,
          delayMs: 800,
        })
        if (landed.ok) {
          return {
            ok: true,
            deposited: inPlayDisplay,
            refunded: localNow,
            balance: money2(debit.balance),
            gameBalance: localNow,
            sessionStake: inPlayDisplay,
            gameInPlay: inPlayUsdt,
            notice: '',
            localApplied: true,
            duplicate: true,
            gameCurrency,
          }
        }
        return {
          ok: false,
          error: '无法确认游戏余额到账，请返回首页稍后重试',
          balance: money2(debit.balance),
          gameBalance: localNow,
          deposited: 0,
          refunded: 0,
          sessionStake: inPlayDisplay,
          gameInPlay: inPlayUsdt,
          localApplied: true,
          duplicate: true,
          gameCurrency,
        }
      } else if ((await usdtToGameCurrency(localNow, gameCurrency)) >= 1) {
        // 本地余额足够：上分上游
        activeUniqueId = `${String(uniqueId).slice(0, 50)}:r${Date.now() % 99999}`
        const localDisplay = Math.floor(await usdtToGameCurrency(localNow, gameCurrency))
        const localUsdtStake = await gameCurrencyToUsdt(localDisplay, gameCurrency)
        debit = await applyGameSessionStart(user.id, {
          gameInPlay: localUsdtStake,
          deposited: localUsdtStake,
          refunded: 0,
          uniqueId: activeUniqueId,
        })
        // 重复请求：禁止进入游戏
        if (debit.duplicate) {
          return {
            ok: false,
            error: '进游请求重复，请返回后重新进入游戏',
            balance: money2(debit.balance),
            gameBalance: localNow,
            deposited: 0,
            refunded: 0,
            sessionStake: 0,
            gameInPlay: 0,
            localApplied: true,
            gameCurrency,
          }
        }
        // 本地余额足够：上分上游
        toDeposit = localDisplay
        usdtDebited = money2(localUsdtStake)
        localDebited = true
        gameBalance = money2(localNow - localUsdtStake)
      } else {
        // 本地余额不足：禁止进入游戏
        return {
          ok: false,
          error: `余额不足，请先充值（至少 1 ${curMeta.unit}）`,
          balance: money2(debit.balance),
          gameBalance: localNow,
          deposited: 0,
          refunded: 0,
          sessionStake: 0,
          gameInPlay: 0,
          localApplied: true,
          gameCurrency,
        }
      }
    } else {
      localDebited = true
      usdtDebited = money2(await displayToUsdt(toDeposit))
      gameBalance = localFractionHeld
    }
  }

  const transferNo = makeTransferNo()
  const upstreamBefore = await syncGameWallet(user.username, code, gameCurrency, { launchFast: true })
  console.log('[enter] deposit start', {
    user: user.username,
    apiCode: code,
    localGameWallet: toDeposit,
    playerUpstreamBefore: upstreamBefore,
  })

  await beginTransferOutbox({
    transferNo,
    userId: user.id,
    username: user.username,
    apiCode: code,
    direction: 'deposit',
    amount: toDeposit,
  })

  let deposited = 0
  let lastDepositError = ''
  const firstTry = await depositToGameDetailed(user.username, toDeposit, code, transferNo, {
    launchFast: true,
    currency: gameCurrency,
  })
  if (firstTry.ok) {
    deposited = money2(firstTry.amount ?? toDeposit)
    await markTransferUpstream(transferNo, true)
    await markTransferCredited(transferNo)
  } else {
    lastDepositError = firstTry.message || ''
    await markTransferUpstream(transferNo, false, lastDepositError)
    if (!shouldSkipDepositProbe(lastDepositError) && isQuotaDepositError(lastDepositError)) {
      const probe = await findMaxDepositable(user.username, toDeposit, code)
      deposited = Math.floor(money2(probe.amount))
      lastDepositError = probe.lastError || lastDepositError
      if (probe.stuckUpstream) {
        console.warn('[enter] probe left funds upstream', user.username, code, deposited)
      }
    }
  }

  deposited = Math.floor(money2(deposited))

  // 意图 ≥1u 却只上了不到 1u：视为失败（常见于额度探测把 0.99 当成功，游戏里仍是 0）
  if (toDeposit >= 1 && deposited > 0 && deposited < 1) {
    lastDepositError = lastDepositError || `可上分额度仅 ${deposited}，低于 1 ${curMeta.unit}`
    if (localDebited) {
      await refundFailedEnterDeposit(user, code, {
        uniqueId: activeUniqueId,
        toDeposit,
        toDepositUsdt: usdtDebited,
        currency: gameCurrency,
      })
    }
    return {
      ok: false,
      error: formatDepositError(lastDepositError, code),
      balance,
      gameBalance: gameBalanceBeforeEnter,
      deposited: 0,
      refunded: toDeposit,
      sessionStake: money2(toDeposit),
      gameInPlay: 0,
      apiCode: code,
      localApplied: localDebited,
      gameCurrency,
    }
  }

  const refundedDisplay = money2(toDeposit - deposited)
  const refundedUsdt = localDebited
    ? money2(usdtDebited - (await displayToUsdt(deposited)))
    : 0

  if (deposited < 0.01) {
    if (localDebited) {
      await refundFailedEnterDeposit(user, code, {
        uniqueId: activeUniqueId,
        toDeposit,
        toDepositUsdt: usdtDebited,
        currency: gameCurrency,
      })
    }
    return {
      ok: false,
      error: formatDepositError(lastDepositError, code),
      balance,
      gameBalance: gameBalanceBeforeEnter,
      deposited: 0,
      refunded: refundedDisplay,
      sessionStake: money2(toDeposit),
      gameInPlay: 0,
      apiCode: code,
      localApplied: localDebited,
      gameCurrency,
    }
  }

  // 关键：接口报成功但上游余额仍为 0 → 禁止开游戏，全额退回
  const landed = await confirmUpstreamFunds(user.username, code, deposited, { currency: gameCurrency })
  console.log('[enter] deposit result', {
    user: user.username,
    apiCode: code,
    toDeposit,
    deposited,
    upstreamAfter: landed.upstream,
    landed: landed.ok,
    lastError: lastDepositError || null,
  })
  if (!landed.ok) {
    console.warn('[enter] deposit not landed', user.username, code, {
      deposited,
      upstream: landed.upstream,
    })

    if (landed.upstream === null) {
      // 读余额失败：尽力提回并退本地，避免 gameInPlay 长期锁定
      if (localDebited) {
        await refundFailedEnterDeposit(user, code, {
          uniqueId: activeUniqueId,
          toDeposit,
          toDepositUsdt: usdtDebited,
          currency: gameCurrency,
        })
      }
      try {
        const { scheduleUpstreamRecovery } = await import('./recoveryQueue.mjs')
        scheduleUpstreamRecovery(user.id, code)
      } catch { /* ignore */ }
      return {
        ok: false,
        error: '无法确认游戏上分到账，已尝试退回，请稍后重试',
        balance,
        gameBalance: gameBalanceBeforeEnter,
        deposited: 0,
        refunded: toDeposit,
        sessionStake: money2(toDeposit),
        gameInPlay: 0,
        apiCode: code,
        localApplied: localDebited,
        gameCurrency,
      }
    }

    if (localDebited) {
      await refundFailedEnterDeposit(user, code, {
        uniqueId: activeUniqueId,
        toDeposit: deposited,
        toDepositUsdt: await displayToUsdt(deposited),
        currency: gameCurrency,
      })
    }
    return {
      ok: false,
      error: landed.upstream != null && landed.upstream + 0.02 >= deposited
        ? '游戏余额确认超时，请稍后重试'
        : '游戏上分未到账，余额已退回游戏钱包',
      balance,
      gameBalance: gameBalanceBeforeEnter,
      deposited: 0,
      refunded: refundedDisplay,
      sessionStake: money2(toDeposit),
      gameInPlay: 0,
      apiCode: code,
      localApplied: localDebited,
      gameCurrency,
    }
  }

  const depositedUsdt = money2(await displayToUsdt(deposited))
  if (localDebited && refundedUsdt >= 0.01) {
    const rfId = `${String(activeUniqueId).slice(0, 55)}:rf`
    await creditGameRecovery(user.id, refundedUsdt, {
      allowDuringInPlay: true,
      uniqueId: rfId,
      remark: `进游额度不足退回本地 (${refundedDisplay} ${gameCurrency})`,
    })
    await setGameInPlay(user.id, depositedUsdt)
  } else if (localDebited) {
    await setGameInPlay(user.id, depositedUsdt)
  }

  let notice = ''
  const localRemainder = money2(localFractionHeld + refundedUsdt)
  if (refundedDisplay > 0) {
    notice = `${deposited} ${curMeta.unit} 已进入游戏，${refundedDisplay} ${curMeta.unit} 留在游戏钱包（≈ ${localRemainder} USDT）`
  } else if (localFractionHeld > 0) {
    notice = `${deposited} ${curMeta.unit} 已进入游戏，${localFractionHeld} USDT 小数留在游戏钱包`
  }

  return {
    ok: true,
    deposited: money2(deposited),
    depositedUsdt,
    refunded: localRemainder,
    balance,
    gameBalance: localRemainder,
    sessionStake: money2(toDeposit),
    gameInPlay: depositedUsdt,
    notice,
    localApplied: localDebited,
    gameCurrency,
  }
}

/**
 * 退出游戏：先按上游读数结算本局盈亏（不依赖提回成功），再尽力提回上游。
 * 例：进游锁定 100、上游剩 95 → 本地游戏钱包 +95，盈亏 -5；提回失败则后台重试，不再卡住结算。
 */
async function settleSessionByUpstreamRead(user, apiCode, sessionBaseline, options = {}) {
  const code = normalizeApiCode(apiCode || config.gameApi.defaultApiCode)
  const baselineUsdt = money2(sessionBaseline)
  const localGame = money2(user.gameBalance)
  const gameCurrency = await resolveUserGameCurrency(user, options.currency)
  const curMeta = currencyMeta(gameCurrency)

  const upstreamRaw = await readUpstreamBalance(user.username, code, {
    retries: 3,
    delayMs: 350,
    currency: gameCurrency,
  })
  if (upstreamRaw === null) {
    return {
      sessionSettled: false,
      ok: false,
      error: '暂时无法读取游戏余额，已安排自动重试，请稍后再退出结算',
      creditAmount: 0,
      pnl: 0,
      upstreamEnd: null,
      upstreamEndDisplay: null,
      gameInPlay: baselineUsdt,
      gameBalance: localGame,
      needsWithdrawRetry: true,
      upstreamRemaining: null,
      sessionBaseline: baselineUsdt,
      gameCurrency,
    }
  }

  const upstreamEndDisplay = money2(upstreamRaw)
  const upstreamEndUsdt = await gameCurrencyToUsdt(upstreamEndDisplay, gameCurrency)
  const pnl = money2(upstreamEndUsdt - baselineUsdt)
  const creditAmount = upstreamEndUsdt >= 0.01 ? upstreamEndUsdt : 0
  const projectedGame = money2(localGame + creditAmount)

  let needsWithdrawRetry = false
  let upstreamRemaining = 0
  if (upstreamEndDisplay >= 0.01) {
    const wd = await withdrawUpstreamToMerchant(user, code, {
      skipCredit: true,
      amountHint: upstreamEndDisplay,
      currency: gameCurrency,
    })
    needsWithdrawRetry = !wd.ok || (wd.upstreamRemaining ?? 0) >= 0.01
    upstreamRemaining = money2(wd.upstreamRemaining ?? (wd.ok ? 0 : upstreamEndDisplay))
  }

  const notice = `本局结算 ${pnl >= 0 ? '+' : ''}${pnl} USDT（${upstreamEndDisplay} ${curMeta.unit}），游戏钱包 ${projectedGame} USDT`

  return {
    sessionSettled: true,
    ok: true,
    creditAmount,
    pnl,
    upstreamEnd: upstreamEndUsdt,
    upstreamEndDisplay,
    recovered: upstreamEndUsdt,
    gameInPlay: 0,
    gameBalance: projectedGame,
    needsWithdrawRetry,
    upstreamRemaining,
    sessionBaseline: baselineUsdt,
    notice,
    gameCurrency,
  }
}

/**
 * 退出游戏：先收本局线路（算盈亏），再扫其它已配置线路遗留资金。
 * 避免「玩过多个厂商」后余额被后台一点一点补回、页面一直变。
 */
export async function exitGameSession(user, apiCode, options = {}) {
  const balance = money2(user.balance)
  let localGame = money2(user.gameBalance)
  const sessionBaseline = money2(user.gameInPlay || 0)
  const code = normalizeApiCode(apiCode || config.gameApi.defaultApiCode)
  const quick = options.quick === true
  const gameCurrency = await resolveUserGameCurrency(user, options.currency)
  const curMeta = currencyMeta(gameCurrency)

  if (!config.gameApi.enabled) {
    return {
      ok: true,
      recovered: 0,
      creditAmount: 0,
      balance,
      gameBalance: localGame,
      gameInPlay: 0,
      pnl: 0,
      sessionBaseline: 0,
      upstreamEnd: 0,
      upstreamRemaining: 0,
      notice: '',
      needsRetry: false,
      needsWithdrawRetry: false,
      sessionSettled: true,
    }
  }

  let working = { ...user, balance, gameBalance: localGame }
  let creditAmount = 0
  let recoveredPrimary = 0
  let remainingTotal = 0
  let needsRetry = false
  let needsWithdrawRetry = false
  let lastError = ''
  let pnlFinal = 0
  let sessionSettled = false
  let notice = ''

  const otherCodes = [...new Set([
    ...(quick ? [] : [
      normalizeApiCode(config.gameApi.defaultApiCode),
      ...(config.gameApi.syncCodes || []).map((c) => normalizeApiCode(c)),
    ]),
  ])].filter((c) => c !== code)

  if (sessionBaseline >= 0.01) {
    const settled = await settleSessionByUpstreamRead(working, code, sessionBaseline, { currency: gameCurrency })
    if (!settled.sessionSettled) {
      needsRetry = true
      lastError = settled.error || lastError
      return {
        ok: false,
        needsRetry: true,
        needsWithdrawRetry: true,
        sessionSettled: false,
        error: lastError,
        recovered: 0,
        creditAmount: 0,
        balance,
        gameBalance: localGame,
        gameInPlay: sessionBaseline,
        pnl: 0,
        sessionBaseline,
        upstreamEnd: null,
        upstreamRemaining: settled.upstreamRemaining,
        persistGameBalance: true,
        notice: lastError || '结算未完成，已安排后台重试',
      }
    }

    sessionSettled = true
    creditAmount = money2(settled.creditAmount)
    recoveredPrimary = money2(settled.upstreamEnd)
    pnlFinal = money2(settled.pnl)
    localGame = money2(settled.gameBalance)
    working = { ...working, gameBalance: localGame }
    needsWithdrawRetry = settled.needsWithdrawRetry
    remainingTotal = money2(settled.upstreamRemaining || 0)
    notice = settled.notice || notice
    if (needsWithdrawRetry) {
      lastError = remainingTotal >= 0.01
        ? `上游仍有 ${remainingTotal} ${curMeta.unit}，已后台重试提回`
        : '上游提回未完成，已后台重试'
    }
  } else {
    const rec = await recoverProviderToGameWallet(working, code, {
      currency: gameCurrency,
      balanceRetries: quick ? 2 : 4,
      balanceDelayMs: quick ? 350 : 700,
    })
    working = {
      ...working,
      balance: money2(rec.balance),
      gameBalance: money2(rec.gameBalance),
    }
    localGame = money2(rec.gameBalance)
    recoveredPrimary = money2(rec.recovered || 0)
    if (!rec.alreadyCredited) creditAmount = money2(creditAmount + recoveredPrimary)
    const rem = money2(rec.upstreamRemaining || 0)
    if (!rec.ok || rem >= 0.01) {
      needsRetry = true
      needsWithdrawRetry = true
      remainingTotal = money2(remainingTotal + Math.max(0, rem))
      lastError = rec.error || lastError || `${apiCodeLabel(code)} 余额未收净`
    }
  }

  for (const c of otherCodes) {
    const rec = await recoverProviderToGameWallet(working, c, { currency: gameCurrency })
    working = {
      ...working,
      balance: money2(rec.balance),
      gameBalance: money2(rec.gameBalance),
    }
    localGame = money2(rec.gameBalance)

    const got = money2(rec.recovered || 0)
    if (!rec.alreadyCredited) creditAmount = money2(creditAmount + got)

    const rem = money2(rec.upstreamRemaining || 0)
    if (!rec.ok || rem >= 0.01) {
      needsRetry = true
      needsWithdrawRetry = true
      remainingTotal = money2(remainingTotal + Math.max(0, rem))
      lastError = rec.error || lastError || `${apiCodeLabel(c)} 余额未收净`
      try {
        const { scheduleUpstreamRecovery } = await import('./recoveryQueue.mjs')
        scheduleUpstreamRecovery(user.id, c)
      } catch { /* ignore */ }
    }
  }

  if (needsWithdrawRetry || needsRetry) {
    try {
      const { scheduleUpstreamRecovery } = await import('./recoveryQueue.mjs')
      scheduleUpstreamRecovery(user.id, code)
      if (!quick) scheduleUpstreamRecovery(user.id, '*')
    } catch { /* ignore */ }
  }

  if (sessionSettled) {
    return {
      ok: true,
      needsRetry: needsWithdrawRetry,
      needsWithdrawRetry,
      sessionSettled: true,
      recovered: recoveredPrimary,
      creditAmount,
      balance,
      gameBalance: localGame,
      gameInPlay: 0,
      pnl: pnlFinal,
      sessionBaseline,
      upstreamEnd: recoveredPrimary,
      upstreamRemaining: remainingTotal,
      notice: needsWithdrawRetry
        ? `${notice}${notice ? '；' : ''}${lastError || '上游提回进行中'}`
        : notice,
    }
  }

  if (needsRetry) {
    return {
      ok: false,
      needsRetry: true,
      needsWithdrawRetry: true,
      sessionSettled: false,
      error: lastError || `上游仍有 ${remainingTotal} USDT，已后台重试回收`,
      recovered: recoveredPrimary,
      creditAmount,
      balance,
      gameBalance: localGame,
      gameInPlay: remainingTotal >= 0.01 ? Math.max(sessionBaseline, remainingTotal) : 0,
      pnl: pnlFinal,
      sessionBaseline,
      upstreamEnd: recoveredPrimary,
      upstreamRemaining: remainingTotal,
      persistGameBalance: true,
      notice: lastError || '回收未完全成功，已安排后台重试',
    }
  }

  if (recoveredPrimary >= 0.01 && !notice) {
    notice = `余额已结算，游戏钱包 ${localGame} USDT`
  }

  return {
    ok: true,
    needsRetry: false,
    needsWithdrawRetry: false,
    sessionSettled: false,
    recovered: recoveredPrimary,
    creditAmount,
    balance,
    gameBalance: localGame,
    gameInPlay: 0,
    pnl: pnlFinal,
    sessionBaseline,
    upstreamEnd: recoveredPrimary,
    upstreamRemaining: 0,
    notice,
  }
}

/** 回收所有已配置接口的余额到游戏钱包（单线路失败会继续扫其它线路） */
export async function recoverAllProviders(user, options = {}) {
  const fast = options.fast !== false
  const scanOpts = fast ? { balanceRetries: 2, balanceDelayMs: 350 } : {}
  let balance = Number(user.balance) || 0
  let gameBalance = Number(user.gameBalance) || 0
  let totalRecovered = 0
  let softNotice = ''
  const pendingCodes = []
  const codes = [...new Set([
    normalizeApiCode(config.gameApi.defaultApiCode),
    ...(config.gameApi.syncCodes || []).map((c) => normalizeApiCode(c)),
  ])]

  // 遍历所有线路，回收余额到游戏钱包
  for (const code of codes) {
    const res = await recoverProviderToGameWallet(
      { ...user, balance, gameBalance },
      code,
      { ...scanOpts, currency: await resolveUserGameCurrency(user) },
    )
    balance = res.balance
    gameBalance = res.gameBalance
    totalRecovered += res.recovered || 0

    if (res.ok && (Math.floor(res.upstreamRemaining || 0) < VENDOR_MIN_WITHDRAW || res.dust)) continue

    const queryFailed = res.upstreamRemaining === null
      && /无法查询|连接|timeout|network|白名单/i.test(String(res.error || ''))
    const withdrawFailed = !res.ok
      && res.upstreamRemaining != null
      && Math.floor(res.upstreamRemaining || 0) >= VENDOR_MIN_WITHDRAW
    if (queryFailed || withdrawFailed) {
      pendingCodes.push(code)
      softNotice = softNotice || '部分线路回收未完成，已安排后台重试'
      if (withdrawFailed && res.error) {
        softNotice = [softNotice, res.error].filter(Boolean).join('；')
      }
      continue
    }

    if (!res.ok || Math.floor(res.upstreamRemaining || 0) >= VENDOR_MIN_WITHDRAW) {
      pendingCodes.push(code)
      softNotice = softNotice || `${apiCodeLabel(code)} 余额未收净，已安排后台重试`
    }
  }

  if (pendingCodes.length) {
    try {
      const { scheduleUpstreamRecovery } = await import('./recoveryQueue.mjs')
      scheduleUpstreamRecovery(user.id, '*')
    } catch { /* ignore */ }
  }

  return {
    ok: true,
    balance,
    gameBalance,
    totalRecovered,
    notice: softNotice || (pendingCodes.length ? '部分线路回收未完成，已安排后台重试' : ''),
    partial: !!softNotice || pendingCodes.length > 0,
  }
}

/** 回收旧 BRL 线路余额到本地主钱包（切换 USD 后一次性处理） */
export async function recoverLegacyBrlBalance(username, apiCode) {
  const code = normalizeApiCode(apiCode || config.gameApi.defaultApiCode)
  if (config.gameApi.currency === 'BRL') return 0
  const brl = await syncGameWallet(username, code, 'BRL')
  const amount = Math.floor(Number(brl) || 0)
  if (amount <= 0) return 0
  const r = await leyPost('withdrawal', {
    username,
    password: gamePassword(username),
    api_code: code,
    amount,
    transferno: makeTransferNo(),
    currency: 'BRL',
  })
  return ok(r) ? amount : 0
}

/** 转入游戏（支持两位小数）；失败时返回上游错误信息 */
async function depositToGameDetailed(username, amount, apiCode, transferno, leyOptions = {}) {
  const code = normalizeApiCode(apiCode || config.gameApi.defaultApiCode)
  const password = gamePassword(username)
  const val = money2(amount)
  const currency = leyOptions.currency || config.gameApi.currency
  const upstreamAmount = Math.floor(val)
  if (upstreamAmount < 1) return { ok: false, message: 'amount_too_small' }
  const member = await ensureGameMember(username, code, { ...leyOptions, currency })
  if (member.error) return { ok: false, message: member.error }
  const res = await leyPost('deposit', {
    username,
    password,
    api_code: code,
    amount: upstreamAmount,
    transferno,
    currency,
  }, leyOptions)
  if (ok(res)) return { ok: true, amount: upstreamAmount }
  const msg = String(res?.Message || res?.message || 'deposit failed')
  console.warn('[deposit]', code, username, upstreamAmount, msg)
  return { ok: false, message: msg }
}

/** 转入游戏（支持两位小数） */
export async function depositToGame(username, amount, apiCode, transferno) {
  const r = await depositToGameDetailed(username, amount, apiCode, transferno)
  return r.ok ? { Code: 0 } : null
}

/** 转出游戏（支持两位小数，如 1.1） */
async function withdrawFromGameDetailed(username, amount, apiCode, transferno, leyOptions = {}) {
  const code = normalizeApiCode(apiCode || config.gameApi.defaultApiCode)
  const val = money2(amount)
  if (val < 0.01) return { ok: false, message: 'amount_too_small' }
  const currency = leyOptions.currency || config.gameApi.currency
  const member = await ensureGameMember(username, code, { ...leyOptions, currency })
  if (member.error) return { ok: false, message: member.error }
  const res = await leyPost('withdrawal', {
    username,
    password: gamePassword(username),
    api_code: code,
    amount: val,
    transferno,
    currency,
  }, leyOptions)
  if (ok(res)) return { ok: true, amount: val }
  const msg = String(res?.Message || res?.message || 'withdraw failed')
  console.warn('[withdraw]', code, username, val, msg)
  return { ok: false, message: msg }
}

/** 转出游戏（支持两位小数，如 1.1） */
export async function withdrawFromGame(username, amount, apiCode, transferno, leyOptions = {}) {
  const r = await withdrawFromGameDetailed(username, amount, apiCode, transferno, leyOptions)
  return r.ok ? { Code: 0 } : null
}

export function makeTransferNo() {
  return `${Date.now()}${crypto.randomBytes(6).toString('hex')}`.slice(0, 32)
}

function parseLeyRtpPayload(data) {
  if (data == null) return 0
  if (Array.isArray(data)) {
    if (!data.length) return 0
    return parseLeyRtpPayload(data[0])
  }
  if (typeof data === 'number') return data
  if (typeof data === 'string' && data.trim() !== '') return Number(data) || 0
  if (typeof data === 'object') {
    const keys = ['rtp', 'value', 'RTP', 'rtp_value']
    for (const k of keys) {
      if (data[k] != null && typeof data[k] !== 'object') return Number(data[k]) || 0
    }
    if (data.data != null) return parseLeyRtpPayload(data.data)
  }
  return 0
}

/** 获取玩家 RTP：POST /ley/get_rtp（星汇） */
export async function getPlayerRtp(username, apiCode, options = {}) {
  if (!config.gameApi.enabled) return { ok: false, message: '游戏接口未启用' }
  const code = normalizeApiCode(apiCode)
  const currency = options.currency || config.gameApi.currency
  const member = await ensureGameMember(username, code, { currency, ...options })
  if (member.error) {
    return { ok: false, message: stripApiCodesFromMessage(member.error) || '游戏账号未就绪' }
  }
  const res = await leyPost('get_rtp', {
    username,
    password: member.password,
    api_code: code,
    currency,
  }, options)
  if (!ok(res)) {
    return {
      ok: false,
      message: stripApiCodesFromMessage(res?.Message || res?.message) || '获取 RTP 失败',
      raw: res,
    }
  }
  return { ok: true, rtp: parseLeyRtpPayload(res?.Data), raw: res }
}

/** 修改玩家 RTP：POST /ley/edit_rtp（星汇，rtp 建议 30–90） */
export async function editPlayerRtp(username, apiCode, rtp, options = {}) {
  if (!config.gameApi.enabled) return { ok: false, message: '游戏接口未启用' }
  const n = Number(rtp)
  if (!Number.isFinite(n)) return { ok: false, message: 'RTP 必须是数字' }
  if (n !== 0 && (n < 30 || n > 90)) {
    return { ok: false, message: 'RTP 仅支持 0（系统默认）或 30–90' }
  }
  const value = Math.round(n)
  const code = normalizeApiCode(apiCode)
  const currency = options.currency || config.gameApi.currency
  const member = await ensureGameMember(username, code, { currency, ...options })
  if (member.error) {
    return { ok: false, message: stripApiCodesFromMessage(member.error) || '游戏账号未就绪' }
  }
  const res = await leyPost('edit_rtp', {
    username,
    password: member.password,
    api_code: code,
    currency,
    rtp: value,
  }, options)
  if (!ok(res)) {
    return {
      ok: false,
      message: stripApiCodesFromMessage(res?.Message || res?.message) || '保存 RTP 失败',
      raw: res,
    }
  }
  const confirmed = parseLeyRtpPayload(res?.Data)
  return { ok: true, rtp: confirmed || value, raw: res }
}

/** 拉取子游戏列表 */
export async function fetchSubGameList(apiCode, page = 1) {
  const res = await leyPost('gamelist', {
    api_code: apiCode,
    currency: config.gameApi.currency,
    status: 1,
    page,
    pageSize: 100,
  })
  if (!ok(res)) return []
  return res?.Data?.list || res?.Data?.data || res?.Data || []
}
