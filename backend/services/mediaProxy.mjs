import http from 'node:http'
import https from 'node:https'
import { URL } from 'node:url'

const cache = new Map()
const inflight = new Map()
const MAX_CACHE = 500
const TTL_MS = 6 * 60 * 60 * 1000
const MAX_BYTES = 8 * 1024 * 1024
const LOOPBACK_PROXY_CANDIDATES = ['http://127.0.0.1:7897', 'http://127.0.0.1:7890', 'http://127.0.0.1:10809']
const PROXY_PICK_TTL_MS = 5 * 60 * 1000
const MAX_CONCURRENT = 6

let cachedProxyUrl
let cachedProxyAt = 0
let activeFetches = 0
const waitQueue = []

const FETCH_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
  'Accept-Language': 'en-US,en;q=0.9,zh-CN;q=0.8',
  'Cache-Control': 'no-cache',
}

const DIRECT_FIRST_HOSTS = ['aybk.cn', 'cdn.bbrjogo.com', 'cdn.api-bet.com', 'remit.ee', 'img.remit.ee']
const PROXY_FIRST_HOSTS = ['xh-img.com', 'falicdn']

function envProxyCandidates() {
  return [
    process.env.MEDIA_PROXY,
    process.env.GAME_API_PROXY,
    process.env.HTTP_PROXY,
    process.env.HTTPS_PROXY,
    process.env.http_proxy,
    process.env.https_proxy,
  ].filter((u) => u && String(u).trim())
}

function getProxyCandidates() {
  return [...new Set([...envProxyCandidates(), ...LOOPBACK_PROXY_CANDIDATES])]
}

function isPrivateHost(hostname) {
  const h = String(hostname || '').toLowerCase()
  if (!h || h === 'localhost' || h.endsWith('.local')) return true
  if (h === '::1') return true
  if (/^127\./.test(h)) return true
  if (/^10\./.test(h)) return true
  if (/^192\.168\./.test(h)) return true
  if (/^172\.(1[6-9]|2[0-9]|3[0-1])\./.test(h)) return true
  return false
}

export function isAllowedProxyUrl(raw) {
  try {
    const u = new URL(raw)
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return false
    if (isPrivateHost(u.hostname)) return false
    return true
  } catch {
    return false
  }
}

function imageUrlHost(url) {
  try {
    return new URL(url).hostname.toLowerCase()
  } catch {
    return ''
  }
}

function isDirectFirstHost(url) {
  const host = imageUrlHost(url)
  return DIRECT_FIRST_HOSTS.some((h) => host.includes(h))
}

function isProxyFirstHost(url) {
  const host = imageUrlHost(url)
  return PROXY_FIRST_HOSTS.some((h) => host.includes(h))
}

function sniffImageContentType(buffer, headerType = '') {
  const header = String(headerType || '').split(';')[0].trim().toLowerCase()
  if (/^image\//.test(header)) return header
  if (buffer?.[0] === 0xff && buffer?.[1] === 0xd8) return 'image/jpeg'
  if (buffer?.[0] === 0x89 && buffer?.[1] === 0x50) return 'image/png'
  if (buffer?.slice?.(0, 4)?.toString() === 'RIFF') return 'image/webp'
  if (buffer?.[0] === 0x47 && buffer?.[1] === 0x49) return 'image/gif'
  return header || 'image/jpeg'
}

function trimCache() {
  if (cache.size <= MAX_CACHE) return
  const oldest = [...cache.entries()].sort((a, b) => a[1].at - b[1].at)
  for (let i = 0; i < oldest.length - MAX_CACHE; i += 1) {
    cache.delete(oldest[i][0])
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
        timeout: 300,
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
  if (cachedProxyUrl !== undefined && Date.now() - cachedProxyAt < PROXY_PICK_TTL_MS) {
    return cachedProxyUrl
  }
  for (const url of getProxyCandidates()) {
    if (await proxyPortOpen(url)) {
      cachedProxyUrl = url
      cachedProxyAt = Date.now()
      return url
    }
  }
  cachedProxyUrl = ''
  cachedProxyAt = Date.now()
  return ''
}

function httpsGetViaProxy(url, proxyUrl, timeoutMs, referer = '') {
  return new Promise((resolve, reject) => {
    const target = new URL(url)
    const proxy = new URL(proxyUrl)
    let settled = false
    let connectReq
    let req
    let socket

    const fail = (err) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      try { req?.destroy() } catch { /* ignore */ }
      try { socket?.destroy() } catch { /* ignore */ }
      try { connectReq?.destroy() } catch { /* ignore */ }
      reject(err instanceof Error ? err : new Error(String(err)))
    }

    const timer = setTimeout(() => fail(new Error('timeout')), timeoutMs)

    connectReq = http.request({
      host: proxy.hostname,
      port: proxy.port || 80,
      method: 'CONNECT',
      path: `${target.hostname}:443`,
      timeout: timeoutMs,
    })
    connectReq.on('timeout', () => fail(new Error('timeout')))
    connectReq.on('error', fail)
    connectReq.on('connect', (res, sock) => {
      socket = sock
      if (res.statusCode !== 200) {
        fail(new Error(`proxy CONNECT ${res.statusCode}`))
        return
      }
      req = https.request({
        host: target.hostname,
        path: target.pathname + target.search,
        method: 'GET',
        headers: {
          ...FETCH_HEADERS,
          Referer: referer || `${target.origin}/`,
          Host: target.hostname,
        },
        socket,
        agent: false,
        servername: target.hostname,
        timeout: timeoutMs,
      }, (response) => {
        if (response.statusCode && (response.statusCode < 200 || response.statusCode >= 300)) {
          response.resume()
          fail(new Error(`图片拉取失败: ${response.statusCode}`))
          return
        }
        const chunks = []
        let bytes = 0
        response.on('data', (c) => {
          bytes += c.length
          if (bytes > MAX_BYTES) {
            fail(new Error('图片过大'))
            return
          }
          chunks.push(c)
        })
        response.on('end', () => {
          if (settled) return
          settled = true
          clearTimeout(timer)
          resolve({
            status: response.statusCode || 0,
            contentType: response.headers['content-type'] || '',
            buffer: Buffer.concat(chunks),
          })
        })
        response.on('error', fail)
      })
      req.on('timeout', () => fail(new Error('timeout')))
      req.on('error', fail)
      req.end()
    })
    connectReq.end()
  })
}

function refererCandidates(url) {
  try {
    const host = new URL(url).hostname.toLowerCase()
    if (host.includes('xh-img.com') || host.includes('falicdn')) {
      return [
        'https://ap.xh-api.com/',
        'https://www.xh-api.com/',
        'https://xh-api.com/',
        'https://alicdn.xh-img.com/',
        '',
      ]
    }
    if (host.includes('aybk.cn')) {
      return ['https://aybk.cn/', '']
    }
    const origin = `${new URL(url).origin}/`
    return [origin, '']
  } catch {
    return ['']
  }
}

function httpsDirectGet(url, referer = '', timeoutMs = 20000, redirectsLeft = 3) {
  return new Promise((resolve, reject) => {
    const target = new URL(url)
    let settled = false
    let req

    const fail = (err) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      try { req?.destroy() } catch { /* ignore */ }
      reject(err instanceof Error ? err : new Error(String(err)))
    }

    const timer = setTimeout(() => fail(new Error('timeout')), timeoutMs)
    const headers = {
      ...FETCH_HEADERS,
      Host: target.hostname,
      Referer: referer || `${target.origin}/`,
    }
    if (referer) {
      try {
        headers.Origin = new URL(referer).origin
      } catch { /* ignore */ }
    }
    req = https.request({
      hostname: target.hostname,
      port: target.port || 443,
      path: target.pathname + target.search,
      method: 'GET',
      headers,
      timeout: timeoutMs,
    }, (res) => {
      if (
        res.statusCode
        && res.statusCode >= 300
        && res.statusCode < 400
        && res.headers.location
        && redirectsLeft > 0
      ) {
        res.resume()
        clearTimeout(timer)
        settled = true
        const nextUrl = new URL(res.headers.location, url).href
        resolve(httpsDirectGet(nextUrl, referer, timeoutMs, redirectsLeft - 1))
        return
      }
      if (res.statusCode && (res.statusCode < 200 || res.statusCode >= 300)) {
        res.resume()
        fail(new Error(`图片拉取失败: ${res.statusCode}`))
        return
      }
      const chunks = []
      let bytes = 0
      res.on('data', (c) => {
        bytes += c.length
        if (bytes > MAX_BYTES) {
          fail(new Error('图片过大'))
          return
        }
        chunks.push(c)
      })
      res.on('end', () => {
        if (settled) return
        settled = true
        clearTimeout(timer)
        resolve({
          status: res.statusCode || 200,
          contentType: res.headers['content-type'] || '',
          buffer: Buffer.concat(chunks),
        })
      })
      res.on('error', fail)
    })
    req.on('timeout', () => fail(new Error('timeout')))
    req.on('error', fail)
    req.end()
  })
}

function invalidateProxyCache() {
  cachedProxyUrl = undefined
  cachedProxyAt = 0
}

function acquireFetchSlot() {
  if (activeFetches < MAX_CONCURRENT) {
    activeFetches += 1
    return Promise.resolve()
  }
  return new Promise((resolve) => {
    waitQueue.push(() => {
      activeFetches += 1
      resolve()
    })
  })
}

function releaseFetchSlot() {
  activeFetches = Math.max(0, activeFetches - 1)
  const next = waitQueue.shift()
  if (next) next()
}

async function tryDirectFetch(url, referer = '') {
  const headers = { ...FETCH_HEADERS }
  if (referer) headers.Referer = referer
  const res = await fetch(url, {
    headers,
    signal: AbortSignal.timeout(20000),
  })
  if (!res.ok) {
    throw new Error(`图片拉取失败: ${res.status}`)
  }
  const buffer = Buffer.from(await res.arrayBuffer())
  if (buffer.length < 64) {
    throw new Error('图片内容无效')
  }
  return {
    status: res.status,
    contentType: res.headers.get('content-type') || '',
    buffer,
  }
}

async function fetchImageBuffer(url) {
  const referers = refererCandidates(url)
  let proxyFailed = false
  let lastStatus = 0
  const directFirst = isDirectFirstHost(url)
  const proxyFirst = isProxyFirstHost(url)

  const tryDirect = async () => {
    for (const referer of referers) {
      try {
        return await tryDirectFetch(url, referer)
      } catch (err) {
        const m = String(err?.message || '').match(/图片拉取失败:\s*(\d+)/)
        if (m) lastStatus = Number(m[1])
      }
    }
    if (url.startsWith('https://')) {
      for (const referer of referers) {
        try {
          const res = await httpsDirectGet(url, referer, 20000)
          if (res.buffer?.length > 64) return res
        } catch (err) {
          const m = String(err?.message || '').match(/图片拉取失败:\s*(\d+)/)
          if (m) lastStatus = Number(m[1])
        }
      }
    }
    return null
  }

  const tryProxy = async () => {
    if (!url.startsWith('https://')) return null
    const proxyUrl = await pickProxyUrl()
    if (!proxyUrl) return null
    for (const referer of referers) {
      try {
        const res = await httpsGetViaProxy(url, proxyUrl, 20000, referer)
        if (res.status >= 200 && res.status < 300 && res.buffer?.length > 64) return res
        lastStatus = res.status
      } catch {
        proxyFailed = true
      }
    }
    if (proxyFailed) invalidateProxyCache()
    return null
  }

  if (proxyFirst && !directFirst) {
    const proxied = await tryProxy()
    if (proxied) return proxied
    const direct = await tryDirect()
    if (direct) return direct
  } else {
    const direct = await tryDirect()
    if (direct) return direct
    const proxied = await tryProxy()
    if (proxied) return proxied
  }

  throw new Error(lastStatus ? `图片拉取失败: ${lastStatus}` : '图片拉取失败')
}

export async function fetchProxiedImage(url) {
  if (!isAllowedProxyUrl(url)) {
    throw new Error('不允许的图片地址')
  }

  const hit = cache.get(url)
  if (hit && Date.now() - hit.at < TTL_MS) {
    return { buffer: hit.buffer, contentType: hit.contentType }
  }

  const pending = inflight.get(url)
  if (pending) return pending

  const task = (async () => {
    await acquireFetchSlot()
    try {
      let lastErr
      for (let attempt = 0; attempt < 2; attempt += 1) {
        try {
          const { buffer, contentType: headerType } = await fetchImageBuffer(url)
          if (buffer.length > MAX_BYTES) {
            throw new Error('图片过大')
          }

          const contentType = sniffImageContentType(buffer, headerType)
          cache.set(url, { buffer, contentType, at: Date.now() })
          trimCache()
          return { buffer, contentType }
        } catch (err) {
          lastErr = err
          if (attempt === 0) {
            await new Promise((r) => setTimeout(r, 250))
          }
        }
      }
      throw lastErr
    } finally {
      releaseFetchSlot()
    }
  })()

  inflight.set(url, task)
  try {
    return await task
  } finally {
    inflight.delete(url)
  }
}

export function isProxiableImage(url) {
  if (!url || typeof url !== 'string') return false
  if (url.startsWith('/')) return false
  return isAllowedProxyUrl(url)
}
