import http from 'node:http'
import https from 'node:https'
import { URL } from 'node:url'
import { config } from '../config.mjs'
import {
  ensureMerchantToken,
  isMerchantAuthFailure,
  refreshMerchantToken,
} from './merchantAuth.mjs'
import { editPlayerRtp, getPlayerRtp } from './game.mjs'

const PROXY_CANDIDATES = ['http://127.0.0.1:7897', 'http://127.0.0.1:7890', 'http://127.0.0.1:10809']
const TIMEOUT_MS = 15000

/** 返奖控制支持的接口（/ley/get_rtp、/ley/edit_rtp 文档） */
export const RTP_API_CODES = ['PGS', 'FCS', 'PPS', 'CQ9S', 'JDBS', 'JILIS', 'WGS']

function pickProxyUrl() {
  const configured = config.merchantApi?.proxy || config.gameApi.proxy || ''
  if (configured) return configured
  return ''
}

async function proxyPortOpen(proxyUrl) {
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

async function resolveProxyUrl() {
  const configured = pickProxyUrl()
  if (configured) {
    // 配置了代理但本机 Clash 没开时，必须直连，否则报 ECONNREFUSED 127.0.0.1:7897
    if (await proxyPortOpen(configured)) return configured
    console.warn('[merchant-rtp] proxy unreachable, fallback direct:', configured)
    return ''
  }
  for (const url of PROXY_CANDIDATES) {
    if (await proxyPortOpen(url)) return url
  }
  return ''
}

function buildHeaders(body) {
  const headers = {
    Accept: 'application/json, text/plain, */*',
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
  }
  const token = String(config.merchantApi?.token || '').trim()
  if (token) {
    headers.Authorization = token.startsWith('Bearer ') ? token : `Bearer ${token}`
  }
  if (body != null) {
    headers['Content-Type'] = 'application/json'
    headers['Content-Length'] = Buffer.byteLength(body)
  }
  const cookie = String(config.merchantApi?.cookie || '').trim()
  if (cookie) headers.Cookie = cookie
  return headers
}

function httpsRequestViaProxy(url, { method = 'GET', body = null, proxyUrl }) {
  return new Promise((resolve, reject) => {
    const target = new URL(url)
    const proxy = new URL(proxyUrl)
    const timer = setTimeout(() => reject(new Error('请求超时')), TIMEOUT_MS)
    const payload = body == null ? null : JSON.stringify(body)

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
        reject(new Error(`代理 CONNECT ${res.statusCode}`))
        return
      }
      const req = https.request({
        host: target.hostname,
        path: target.pathname + target.search,
        method,
        headers: {
          ...buildHeaders(payload),
          Host: target.hostname,
        },
        socket,
        agent: false,
        servername: target.hostname,
      }, (response) => {
        clearTimeout(timer)
        const chunks = []
        response.on('data', (c) => chunks.push(c))
        response.on('end', () => {
          resolve({
            status: response.statusCode || 0,
            text: Buffer.concat(chunks).toString('utf8'),
          })
        })
      })
      req.on('error', (err) => {
        clearTimeout(timer)
        reject(err)
      })
      if (payload) req.write(payload)
      req.end()
    })
    connectReq.end()
  })
}

async function merchantRequest(method, path, body = null, { retried = false } = {}) {
  await ensureMerchantToken()
  const base = String(config.merchantApi?.baseUrl || 'https://api.xinghui.bet').replace(/\/$/, '')
  const url = `${base}${path.startsWith('/') ? path : `/${path}`}`
  const proxyUrl = await resolveProxyUrl()

  let result
  try {
    if (proxyUrl) {
      result = await httpsRequestViaProxy(url, { method, body, proxyUrl })
    } else {
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
      try {
        const payload = body == null ? undefined : JSON.stringify(body)
        const res = await fetch(url, {
          method,
          headers: buildHeaders(payload ?? null),
          body: payload,
          signal: controller.signal,
        })
        result = { status: res.status, text: await res.text() }
      } finally {
        clearTimeout(timer)
      }
    }
  } catch (err) {
    const raw = err?.message || String(err)
    if (/ECONNREFUSED.*7897|ECONNREFUSED.*7890|ECONNREFUSED.*10809/i.test(raw)) {
      throw new Error('本地代理未启动（127.0.0.1:7897）。东京服务器请清空 MERCHANT_API_PROXY / 后台「代理」后直连星汇')
    }
    if (/ECONNREFUSED/i.test(raw)) {
      throw new Error(`连接被拒绝：${raw}`)
    }
    if (err?.name === 'AbortError' || /timeout|超时/i.test(raw)) {
      throw new Error('请求星汇商户接口超时，请稍后重试')
    }
    throw err
  }

  let json = null
  try {
    json = result.text ? JSON.parse(result.text) : null
  } catch {
    json = null
  }

  const response = { status: result.status, text: result.text, json }

  if (!retried && isMerchantAuthFailure(response)) {
    const refreshed = await refreshMerchantToken({ force: true })
    if (refreshed.ok) {
      return merchantRequest(method, path, body, { retried: true })
    }
  }

  return response
}

function isMerchantSuccess(res) {
  if (res.status < 200 || res.status >= 300) return false
  const json = res.json
  if (!json || typeof json !== 'object') return true
  if (json.ok === false || json.success === false) return false
  const code = json.code ?? json.status ?? json.errcode
  if (code != null) {
    const n = Number(code)
    // 星汇 merchant：code=1 表示成功；部分接口用 0/200
    if (n === 1 || n === 0 || n === 200) return true
    return false
  }
  return true
}

function rawMerchantError(res) {
  const json = res.json
  if (json && typeof json === 'object') {
    const code = Number(json.code)
    if (code === 1 || code === 0 || code === 200) return ''
    return json.message || json.msg || json.error || (Number.isFinite(code) && code !== 0 ? `接口错误 code=${code}` : '')
  }
  return res.text?.slice(0, 200) || `请求失败 HTTP ${res.status}`
}

function merchantErrorMessage(res) {
  return localizeMerchantError(rawMerchantError(res))
}

export function isNeverLoggedRtpError(raw) {
  const msg = String(raw || '')
  return /从未登陆|从未登录|尚未进入|has not logged into the game|never logged/i.test(msg)
}

/** 星汇接口英文/中文报错 → 友好中文 */
function localizeMerchantError(raw) {
  let msg = String(raw || '').trim()
  if (!msg) return ''

  // 去掉 "FCS get_rtp" / "get_rtp" / "PGS edit_rtp" 等前缀
  msg = msg.replace(/^[A-Z0-9]+\s+(get_rtp|edit_rtp)\s*/i, '').trim()
  msg = msg.replace(/^(get_rtp|edit_rtp)\s*/i, '').trim()
  msg = msg.replace(/\b(PGS|FCS|PPS|CQ9S|JDBS|JILIS|WGS|AGS)\b/gi, '').replace(/\s{2,}/g, ' ').trim()

  if (isNeverLoggedRtpError(msg)) {
    return '未进过该厂商游戏（进过 PG 只对 PG Soft 生效，其他厂商需分别进入一次）'
  }

  const rules = [
    [/player has not logged into the game yet, cannot get or set rtp/i, '未进过该厂商游戏，无法获取或设置返奖'],
    [/player has not logged into the game yet/i, '未进过该厂商游戏'],
    [/cannot get or set rtp/i, '无法获取或设置返奖'],
    [/member (does not exist|not found)|该条数据会员不存在/i, '星汇会员不存在，请核对会员 ID'],
    [/unauthorized|invalid token|token expired|authentication failed|登录认证失败/i, '登录认证失败，请更新星汇平台 Token'],
    [/permission denied|forbidden/i, '没有操作权限'],
    [/request timeout|timeout/i, '请求超时，请检查网络或代理'],
    [/proxy connect/i, '代理连接失败，请检查代理地址'],
    [/network|econnrefused|enotfound/i, '网络连接失败'],
    [/too many requests|rate limit/i, '请求过于频繁，请稍后再试'],
    [/invalid rtp|rtp.*(invalid|error)/i, 'RTP 数值无效，仅支持 0 或 30–90'],
  ]

  for (const [pattern, zh] of rules) {
    if (pattern.test(msg)) return zh
  }

  if (/^接口错误 code=\d+$/.test(msg)) return msg

  // 仍含大量英文时保留原文，避免误译
  if (/[a-zA-Z]{4,}/.test(msg)) return msg

  return msg
}

function formatRtpRowError(apiCode, raw) {
  void apiCode
  const zh = localizeMerchantError(raw)
  if (!zh) return ''
  // 不向前台展示 PGS/FCS 等线路码
  return zh.replace(/\b(PGS|FCS|PPS|CQ9S|JDBS|JILIS|WGS|AGS)\b\s*[：:：]?\s*/gi, '').trim() || zh
}

function memberKey(username, memberId, override) {
  const custom = String(override || '').trim()
  if (custom) return custom
  const mode = String(config.merchantApi?.memberKey || 'username').toLowerCase()
  if (mode === 'id' && memberId != null && String(memberId).trim() !== '') {
    return String(memberId).trim()
  }
  const name = String(username || '').trim()
  if (name) return name
  return memberId != null ? String(memberId).trim() : ''
}

function rtpPath(action, apiCode, key) {
  return `/merchant/username/${action}/${encodeURIComponent(apiCode)}/${encodeURIComponent(key)}`
}

function parseRtpValue(payload) {
  if (payload == null) return 0
  if (typeof payload === 'number') return payload
  if (typeof payload === 'string' && payload.trim() !== '') return Number(payload) || 0
  if (typeof payload === 'object') {
    const keys = ['rtp', 'value', 'RTP', 'rtp_value', 'data']
    for (const k of keys) {
      if (payload[k] != null && typeof payload[k] !== 'object') {
        return Number(payload[k]) || 0
      }
    }
    if (payload.data && typeof payload.data === 'object') {
      return parseRtpValue(payload.data)
    }
  }
  return 0
}

export function validateRtpValue(value) {
  const n = Number(value)
  if (!Number.isFinite(n)) return { ok: false, message: 'RTP 必须是数字' }
  if (n === 0) return { ok: true, value: 0 }
  if (n < 30 || n > 90) return { ok: false, message: 'RTP 仅支持 0（系统默认）或 30–90' }
  return { ok: true, value: Math.round(n) }
}

/** 获取单个接口 RTP（走游戏 API POST /ley/get_rtp） */
export async function getMemberRtp(apiCode, username, memberId, merchantKey, options = {}) {
  void memberId
  void merchantKey
  const res = await getPlayerRtp(username, apiCode, options)
  if (res.ok) return { ok: true, rtp: res.rtp, raw: res.raw, neverLoggedIn: false }
  const message = formatRtpRowError(apiCode, res.message || '获取失败')
  return {
    ok: false,
    message,
    neverLoggedIn: isNeverLoggedRtpError(res.message || message),
  }
}

/** 设置单个接口 RTP（走游戏 API POST /ley/edit_rtp） */
export async function setMemberRtp(apiCode, username, memberId, rtp, merchantKey, options = {}) {
  void memberId
  void merchantKey
  const check = validateRtpValue(rtp)
  if (!check.ok) return check
  const res = await editPlayerRtp(username, apiCode, check.value, options)
  if (res.ok) return { ok: true, rtp: res.rtp, raw: res.raw, neverLoggedIn: false }
  const message = formatRtpRowError(apiCode, res.message || '保存失败')
  return {
    ok: false,
    message,
    neverLoggedIn: isNeverLoggedRtpError(res.message || message),
  }
}

/** 批量获取各接口 RTP（并行请求，失败则默认 0） */
export async function getMemberRtpAll(username, memberId, codes = RTP_API_CODES, merchantKey, options = {}) {
  return Promise.all(codes.map(async (apiCode) => {
    const res = await getMemberRtp(apiCode, username, memberId, merchantKey, options)
    return {
      apiCode,
      rtp: res.ok ? res.rtp : 0,
      error: res.ok ? '' : res.message,
      neverLoggedIn: !!res.neverLoggedIn,
    }
  }))
}

function normalizeMemberRow(row) {
  if (!row || typeof row !== 'object') return null
  const id = row.id ?? row.member_id ?? row.user_id
  if (id == null) return null
  return {
    id: Number(id),
    username: String(row.username || '').trim(),
    prefixUsername: String(row.prefix_username || row.prefixUsername || '').trim(),
    status: Number(row.status ?? 0),
    statusText: String(row.status_text || row.statusText || '').trim(),
    currency: String(row.currency || '').trim().toUpperCase(),
    createdTime: String(row.createdtime || row.created_time || '').trim(),
    ip: String(row.ip || '').trim(),
  }
}

function pickBestMember(candidates, preferCurrency = '') {
  if (!candidates.length) return null
  const cur = String(preferCurrency || config.gameApi?.currency || 'USD').toUpperCase()
  const active = candidates.filter((m) => m.status === 0)
  const pool = active.length ? active : candidates
  const byCurrency = pool.filter((m) => m.currency === cur)
  if (byCurrency.length === 1) return byCurrency[0]
  if (byCurrency.length > 1) {
    return [...byCurrency].sort((a, b) => b.id - a.id)[0]
  }
  if (pool.length === 1) return pool[0]
  return [...pool].sort((a, b) => b.id - a.id)[0]
}

/** 分页查询星汇会员列表 */
export async function listMerchantMembers({ page = 1, size = 30, username = '' } = {}) {
  const params = new URLSearchParams({
    page: String(Math.max(1, Number(page) || 1)),
    size: String(Math.min(100, Math.max(1, Number(size) || 30))),
    username: String(username || '').trim(),
  })
  const res = await merchantRequest('GET', `/merchant/username/list_v2?${params}`)
  if (!isMerchantSuccess(res)) {
    return { ok: false, message: merchantErrorMessage(res) || `查询失败 HTTP ${res.status}` }
  }
  const data = res.json?.data || {}
  const list = Array.isArray(data.list) ? data.list.map(normalizeMemberRow).filter(Boolean) : []
  const pg = data.pagination || {}
  return {
    ok: true,
    list,
    pagination: {
      page: Number(pg.current_page ?? page) || 1,
      size: Number(pg.per_page ?? size) || 30,
      totalPages: Number(pg.total_pages ?? 1) || 1,
      total: Number(pg.total ?? list.length) || list.length,
    },
  }
}

/** 按用户名查星汇会员 ID（自动翻页，支持多名同用户名时择优） */
export async function findMerchantMemberByUsername(username, { maxPages = 20, size = 30 } = {}) {
  const name = String(username || '').trim()
  if (!name) return { ok: false, message: '请提供用户名' }

  const all = []
  let page = 1
  let totalPages = 1

  while (page <= totalPages && page <= maxPages) {
    const res = await listMerchantMembers({ page, size, username: name })
    if (!res.ok) return res
    all.push(...res.list)
    totalPages = res.pagination.totalPages || 1
    const exact = res.list.filter((m) => m.username.toLowerCase() === name.toLowerCase())
    if (exact.length && page >= totalPages) break
    page += 1
  }

  const matches = all.filter((m) => m.username.toLowerCase() === name.toLowerCase())
  if (!matches.length) {
    return {
      ok: false,
      message: '该玩家尚未进入游戏，游戏上游账号未开通，需先启动并进入任意游戏后才能调控返奖',
      candidates: [],
    }
  }

  const member = pickBestMember(matches)
  return {
    ok: true,
    member,
    candidates: matches,
    picked: matches.length > 1,
  }
}
