import { createPrivateKey, createPublicKey, createSign, createVerify, generateKeyPairSync } from 'node:crypto'

export const DEFAULT_GLOBALPAY_API = 'https://api.globalpayqs.com'
export const DEFAULT_GLOBALPAY_APP_ID = '220260806070001'
export const DEFAULT_GLOBALPAY_SECRET = 'KQ0ESP8ETYEABGS81G6WSEIO7PTWYPKM'
const CREATE_PATH = '/api/open/v1/payin/create'
const QUERY_PATH = '/api/open/v1/payin/query'
const LEGACY_MERCHANT_IDS = new Set(['2100', 'KQ0ESP8ETYEABGS81G6WSEIO7PTWYPKM'])
const ALLOWED_LANGUAGES = new Set(['en-US', 'id-ID', 'th-TH', 'vi-VN'])

function looksLikePem(value, kind = 'private') {
  const s = String(value || '')
  if (kind === 'public') return /BEGIN (RSA )?PUBLIC KEY/.test(s)
  return /BEGIN (RSA )?PRIVATE KEY/.test(s)
}

function normalizePem(raw, type = 'PRIVATE KEY') {
  const s = String(raw || '').trim().replace(/\\n/g, '\n')
  if (!s) return ''
  if (s.includes('BEGIN')) return s
  const body = s.replace(/\s+/g, '')
  if (!body) return ''
  const lines = body.match(/.{1,64}/g)?.join('\n') || body
  return `-----BEGIN ${type}-----\n${lines}\n-----END ${type}-----`
}

function isEmptySignValue(value) {
  if (value == null) return true
  if (Array.isArray(value) && value.length === 0) return true
  if (typeof value === 'number' && value === 0) return true
  if (typeof value === 'object') return false
  const s = String(value)
  return s === '' || s === '0'
}

function stringifySignValue(value) {
  if (value != null && typeof value === 'object') {
    try { return JSON.stringify(value) } catch { return String(value) }
  }
  return String(value)
}

export function buildSignString(params = {}, extraOmit = []) {
  const omit = new Set(['sign', 'sign_str', ...extraOmit])
  const keys = Object.keys(params)
    .filter((k) => {
      if (omit.has(k)) return false
      const v = params[k]
      if (v != null && typeof v === 'object') return stringifySignValue(v) !== ''
      return !isEmptySignValue(v)
    })
    .sort()
  return keys.map((k) => `${k}=${stringifySignValue(params[k])}`).join('&')
}

/** GlobalPay 文档：RSA 2048 + PKCS8，私钥签名 / 公钥验签。 */
export function generatePkcs8KeyPair() {
  return generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  })
}

export function publicKeyFromPrivate(privateKeyPem) {
  const pem = normalizePem(privateKeyPem, 'PRIVATE KEY')
  if (!pem) return ''
  const key = createPrivateKey(pem)
  return createPublicKey(key).export({ type: 'spki', format: 'pem' })
}

export function publicKeyBody(pem) {
  return String(pem || '')
    .replace(/-----BEGIN [^-]+-----/g, '')
    .replace(/-----END [^-]+-----/g, '')
    .replace(/\s+/g, '')
}

export function isRsaKeyError(err) {
  const code = String(err?.code || '')
  const msg = String(err?.message || err || '')
  if (/ERR_OSSL|ERR_CRYPTO/.test(code)) return true
  return /未配置 RSA 私钥|DECODER routines|PEM routines|unsupported|passphrase required|error:1[Ee]08010[Cc]/i.test(msg)
}

export function canSignWithPrivateKey(privateKeyPem) {
  try {
    signRsa2('appId=ping', privateKeyPem)
    return true
  } catch {
    return false
  }
}

export function signRsa2(raw, privateKeyPem) {
  const pem = normalizePem(privateKeyPem, 'PRIVATE KEY')
  if (!pem) throw new Error('商户通道未配置 RSA 私钥')
  const signer = createSign('RSA-SHA256')
  signer.update(String(raw || ''), 'utf8')
  signer.end()
  return signer.sign(pem, 'base64')
}

export function verifyRsa2(raw, signature, publicKeyPem) {
  const got = String(signature || '').trim()
  if (!got) return false
  const pems = [
    String(publicKeyPem || '').trim().replace(/\\n/g, '\n'),
    normalizePem(publicKeyPem, 'PUBLIC KEY'),
    normalizePem(publicKeyPem, 'RSA PUBLIC KEY'),
  ].filter(Boolean)
  const signs = [got, got.replace(/ /g, '+')]
  try {
    signs.push(decodeURIComponent(got))
  } catch { /* ignore */ }
  for (const pem of [...new Set(pems)]) {
    if (!pem) continue
    for (const sig of [...new Set(signs.filter(Boolean))]) {
      try {
        const verifier = createVerify('RSA-SHA256')
        verifier.update(String(raw || ''), 'utf8')
        verifier.end()
        if (verifier.verify(pem, sig, 'base64')) return true
      } catch { /* try next */ }
    }
  }
  return false
}

export function resolveMerchantCreds(merchant = {}) {
  const merchantId = String(merchant.merchantId || '').trim()
  const secretKey = String(merchant.secretKey || '').trim()
  const privateKeyRaw = String(merchant.privateKey || '').trim()
  const platformPublicKey = String(merchant.platformPublicKey || '').trim()
  const methodCode = String(merchant.methodCode || '').trim()
  const pemFromSecret = looksLikePem(secretKey) ? secretKey : ''
  let appId = merchantId
  if (!appId || LEGACY_MERCHANT_IDS.has(appId)) {
    appId = DEFAULT_GLOBALPAY_APP_ID
  }
  return {
    appId,
    privateKey: privateKeyRaw || pemFromSecret,
    platformPublicKey,
    methodCode,
    apiUrl: merchant.apiUrl,
  }
}

function mapLanguage(language) {
  const raw = String(language || '').trim()
  if (ALLOWED_LANGUAGES.has(raw)) return raw
  const lower = raw.toLowerCase()
  if (lower.startsWith('id')) return 'id-ID'
  if (lower.startsWith('th')) return 'th-TH'
  if (lower.startsWith('vi')) return 'vi-VN'
  return 'en-US'
}

function lettersName(value, fallback) {
  const s = String(value || '').trim()
  if (/[A-Za-z\u00C0-\u024F]/.test(s)) return s.slice(0, 64)
  return fallback
}

function resolvePayinIdentity({
  identityNo,
  firstName,
  lastName,
  userMobileNumber,
  userUniqueId,
} = {}) {
  const cpf = String(identityNo || '').replace(/\D/g, '')
  const mobile = String(userMobileNumber || '').replace(/\D/g, '')
  let idNo = cpf.length >= 8 ? cpf : mobile
  if (idNo.length < 8) {
    idNo = String(userUniqueId || '').replace(/\D/g, '').padStart(11, '8').slice(-11)
  }
  const first = lettersName(firstName, 'Player')
  const last = lettersName(lastName, 'Hero')
  return {
    identityNo: idNo,
    identityName: `${first} ${last}`.trim(),
    firstName: first,
    lastName: last,
  }
}

function compactContent(fields = {}) {
  const content = {}
  for (const [key, value] of Object.entries(fields)) {
    if (value == null) continue
    const s = typeof value === 'string' ? value.trim() : String(value)
    if (s === '') continue
    content[key] = typeof value === 'number' ? value : s
  }
  return content
}

function buildEnvelope({ appId, privateKey, contentObj, trackId }) {
  const id = String(appId || '').trim()
  if (!id) throw new Error('商户通道未配置 AppId')
  const content = JSON.stringify(contentObj || {})
  const payload = {
    appId: id,
    content,
    signType: 'RSA2',
    timestamp: String(Math.floor(Date.now() / 1000)),
    version: '1.0',
  }
  const track = String(trackId || '').replace(/[^a-zA-Z0-9]/g, '').slice(0, 32)
  if (track) payload.trackId = track
  payload.sign = signRsa2(buildSignString(payload), privateKey)
  return payload
}

function encodeForm(params = {}) {
  return Object.keys(params)
    .filter((k) => params[k] != null && String(params[k]) !== '')
    .map((k) => `${encodeURIComponent(k)}=${encodeURIComponent(String(params[k]))}`)
    .join('&')
}

function normalizeApiBase(url) {
  const v = String(url || '').trim().replace(/\/$/, '')
  return v || DEFAULT_GLOBALPAY_API
}

function isApiSuccess(json) {
  const code = json?.code
  return Number(code) === 0 || Number(code) === 200 || String(code).toLowerCase() === 'success'
}

async function postOpenApi(apiUrl, path, envelope) {
  const endpoint = `${normalizeApiBase(apiUrl)}${path}`
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), 20000)
  let json
  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
      },
      body: encodeForm(envelope),
      signal: ctrl.signal,
    })
    const text = await res.text()
    try {
      json = JSON.parse(text)
    } catch {
      throw new Error(`支付通道响应异常（HTTP ${res.status}）`)
    }
  } catch (err) {
    if (err?.name === 'TimeoutError' || err?.name === 'AbortError') {
      throw new Error('支付通道超时，请稍后重试')
    }
    throw err
  } finally {
    clearTimeout(timer)
  }
  return json
}

function unwrapData(json) {
  let data = json?.data
  if (typeof data === 'string') {
    try { data = JSON.parse(data) } catch { data = {} }
  }
  return data && typeof data === 'object' ? data : {}
}

export function parseNotifyContent(raw = {}) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  let content = raw.content
  if (typeof content === 'string') {
    try { content = JSON.parse(content) } catch { content = {} }
  }
  if (!content || typeof content !== 'object' || Array.isArray(content)) content = {}
  const nested = raw.data && typeof raw.data === 'object' && !Array.isArray(raw.data) ? raw.data : {}
  return { ...raw, ...nested, ...content }
}

function extractRawJsonProperty(rawJson, key) {
  const src = String(rawJson || '')
  const match = src.match(new RegExp(`"${key}"\\s*:\\s*`))
  if (!match) return null
  let i = match.index + match[0].length
  while (i < src.length && /\s/.test(src[i])) i += 1
  if (src[i] === '"') {
    let j = i + 1
    let escaped = false
    for (; j < src.length; j += 1) {
      const ch = src[j]
      if (escaped) {
        escaped = false
        continue
      }
      if (ch === '\\') {
        escaped = true
        continue
      }
      if (ch === '"') {
        try { return JSON.parse(src.slice(i, j + 1)) } catch { return src.slice(i + 1, j) }
      }
    }
    return null
  }
  if (src[i] === '{') {
    let depth = 0
    let inStr = false
    let escaped = false
    for (let j = i; j < src.length; j += 1) {
      const ch = src[j]
      if (inStr) {
        if (escaped) escaped = false
        else if (ch === '\\') escaped = true
        else if (ch === '"') inStr = false
        continue
      }
      if (ch === '"') inStr = true
      else if (ch === '{') depth += 1
      else if (ch === '}') {
        depth -= 1
        if (depth === 0) return src.slice(i, j + 1)
      }
    }
  }
  return null
}

export function parseGlobalPayNotifyRaw(text = '', contentType = '') {
  const raw = String(text || '').trim()
  const ct = String(contentType || '').toLowerCase()
  if (!raw) return {}
  if (raw.startsWith('{')) {
    try {
      const json = JSON.parse(raw)
      if (json && typeof json === 'object' && !Array.isArray(json)) {
        const rawContent = extractRawJsonProperty(raw, 'content')
        if (rawContent != null) json.content = rawContent
        return json
      }
    } catch { /* fall through */ }
  }
  if (ct.includes('urlencoded') || raw.includes('=')) {
    return Object.fromEntries(new URLSearchParams(raw))
  }
  return {}
}

function collectContentVariants(envelope = {}, rawText = '') {
  const variants = []
  const rawContent = rawText ? extractRawJsonProperty(rawText, 'content') : null
  if (rawContent != null) variants.push(rawContent)
  if (typeof envelope.content === 'string') {
    variants.push(envelope.content)
    try {
      const parsed = JSON.parse(envelope.content)
      if (parsed && typeof parsed === 'object') variants.push(JSON.stringify(parsed))
    } catch { /* ignore */ }
  } else if (envelope.content && typeof envelope.content === 'object') {
    try { variants.push(JSON.stringify(envelope.content)) } catch { /* ignore */ }
  }
  return [...new Set(variants.filter((item) => item != null && String(item) !== ''))]
}

function notifySignCandidates(envelope = {}, rawText = '') {
  const params = envelope && typeof envelope === 'object' && !Array.isArray(envelope)
    ? { ...envelope }
    : {}
  delete params.sign
  delete params.sign_str

  const omitSets = [
    [],
    ['signType', 'sign_type'],
    ['method'],
    ['method', 'signType', 'sign_type'],
  ]
  const strings = []
  const contents = collectContentVariants(params, rawText)
  const contentList = contents.length ? contents : [params.content]

  for (const content of contentList) {
    const all = { ...params, content }
    for (const extraOmit of omitSets) {
      strings.push(buildSignString(all, extraOmit))
    }
    if (typeof content === 'string') {
      try {
        const inner = JSON.parse(content)
        if (inner && typeof inner === 'object' && !Array.isArray(inner)) {
          const flat = { ...all, ...inner }
          delete flat.content
          for (const extraOmit of omitSets) {
            strings.push(buildSignString(flat, extraOmit))
          }
        }
      } catch { /* ignore */ }
    }
  }
  return [...new Set(strings.filter(Boolean))]
}

export function verifyGlobalPayNotify(envelope = {}, platformPublicKey = '', rawText = '') {
  const sign = String(envelope?.sign || envelope?.sign_str || '').trim()
  if (!sign || !String(platformPublicKey || '').trim()) return false
  for (const raw of notifySignCandidates(envelope, rawText)) {
    if (verifyRsa2(raw, sign, platformPublicKey)) return true
  }
  return false
}

/** @deprecated 旧 MD5 验签保留给历史日志排查，新通道走 RSA2。 */
export function signGlobalPay(params = {}, secret = '') {
  const keys = Object.keys(params)
    .filter((k) => k !== 'sign' && k !== 'sign_type' && params[k] != null && String(params[k]) !== '')
    .sort()
  const raw = keys.map((k) => `${k}=${params[k]}`).join('&') + String(secret || '')
  return raw
}

export function verifyGlobalPaySign(params = {}, secretOrPublicKey = '') {
  const got = String(params?.sign || '').trim()
  if (!got) return false
  if (looksLikePem(secretOrPublicKey, 'public') || String(secretOrPublicKey || '').includes('BEGIN')) {
    return verifyGlobalPayNotify(params, secretOrPublicKey)
  }
  return false
}

export async function createGlobalPayOrder({
  apiUrl,
  merchantId,
  secretKey,
  privateKey,
  methodCode,
  merchantTradeNo,
  amount,
  notifyUrl,
  clientIp,
  userUniqueId,
  userMobileNumber,
  identityNo,
  firstName,
  lastName,
  userEmail,
  language = 'en-US',
} = {}) {
  const creds = resolveMerchantCreds({
    apiUrl,
    merchantId,
    secretKey,
    privateKey,
    methodCode,
  })
  if (!creds.appId) throw new Error('商户通道未配置 AppId')
  if (!creds.privateKey) throw new Error('商户通道未配置 RSA 私钥')
  if (!creds.methodCode) throw new Error('商户通道未配置支付方式 methodCode')
  const notify = String(notifyUrl || '').trim()
  if (!notify) throw new Error('商户通道回调地址无效')
  const ip = String(clientIp || '').trim() || '8.8.8.8'

  const identity = resolvePayinIdentity({
    identityNo,
    firstName,
    lastName,
    userMobileNumber,
    userUniqueId,
  })
  const content = compactContent({
    merchantTradeNo: String(merchantTradeNo),
    notifyUrl: notify,
    amount: String(amount),
    clientIp: ip,
    methodCode: creds.methodCode,
    userUniqueId: String(userUniqueId || '').trim(),
    language: mapLanguage(language),
    userMobileNumber: String(userMobileNumber || '').replace(/\D/g, ''),
    identityNo: identity.identityNo,
    identityName: identity.identityName,
    firstName: identity.firstName,
    lastName: identity.lastName,
    userEmail: String(userEmail || '').trim(),
  })

  const envelope = buildEnvelope({
    appId: creds.appId,
    privateKey: creds.privateKey,
    contentObj: content,
    trackId: `PAYIN${merchantTradeNo}`,
  })
  const json = await postOpenApi(creds.apiUrl || apiUrl, CREATE_PATH, envelope)
  if (!isApiSuccess(json) || !json?.data) {
    const hint = String(json?.msg || json?.message || '创建支付订单失败').trim()
    console.warn('[globalpay-create]', {
      code: json?.code,
      msg: hint,
      methodCode: creds.methodCode,
      amount: content.amount,
      appId: creds.appId,
    })
    if (Number(json?.code) === 400401 || /签名验证失败/.test(hint)) {
      throw new Error('支付通道签名校验失败，请稍后重试')
    }
    throw new Error(hint || '创建支付订单失败')
  }

  const data = unwrapData(json)
  return {
    platformTradeNo: String(data.platformOrderNo || data.platformTradeNo || ''),
    merchantTradeNo: String(data.merchantOrderNo || data.merchantTradeNo || merchantTradeNo),
    payUrl: String(data.paymentUrl || data.payUrl || '').trim(),
    deepLink: String(data.deepLink || '').trim(),
  }
}

export async function queryGlobalPayOrder({
  apiUrl,
  merchantId,
  secretKey,
  privateKey,
  methodCode,
  merchantTradeNo,
  platformTradeNo,
} = {}) {
  const creds = resolveMerchantCreds({
    apiUrl,
    merchantId,
    secretKey,
    privateKey,
    methodCode,
  })
  if (!creds.appId) throw new Error('商户通道未配置 AppId')
  if (!creds.privateKey) throw new Error('商户通道未配置 RSA 私钥')
  const content = compactContent({
    merchantOrderNo: merchantTradeNo ? String(merchantTradeNo) : '',
    platformOrderNo: platformTradeNo ? String(platformTradeNo) : '',
  })
  if (!content.merchantOrderNo && !content.platformOrderNo) {
    throw new Error('缺少商户订单号')
  }
  const envelope = buildEnvelope({
    appId: creds.appId,
    privateKey: creds.privateKey,
    contentObj: content,
    trackId: `QUERY${content.merchantOrderNo || content.platformOrderNo}`,
  })
  const json = await postOpenApi(creds.apiUrl || apiUrl, QUERY_PATH, envelope)
  if (!isApiSuccess(json) || json?.data == null) {
    throw new Error(String(json?.msg || json?.message || '查询支付订单失败'))
  }
  const data = unwrapData(json)
  return {
    platformTradeNo: String(data.platformOrderNo || data.platformTradeNo || platformTradeNo || ''),
    merchantTradeNo: String(data.merchantOrderNo || data.merchantTradeNo || merchantTradeNo || ''),
    orderMoney: String(data.orderAmount || data.orderMoney || ''),
    orderStatus: Number(data.orderStatus ?? data.order_status),
    curType: data.curType,
    createTime: data.createTime,
    updateTime: data.updateTime || data.payTime,
  }
}

/** 用查询接口探测签名：400205 订单不存在 = 签名已通过；400401 = 上游公钥与本地私钥不一致。 */
export async function pingGlobalPaySign(merchant = {}) {
  const creds = resolveMerchantCreds(merchant)
  if (!creds.appId) return { ok: false, code: 0, msg: '未配置 AppId' }
  if (!creds.privateKey) return { ok: false, code: 0, msg: '未配置 RSA 私钥' }
  if (!canSignWithPrivateKey(creds.privateKey)) {
    return { ok: false, code: 0, msg: '本地私钥无法签名（格式损坏）' }
  }
  const envelope = buildEnvelope({
    appId: creds.appId,
    privateKey: creds.privateKey,
    contentObj: { merchantOrderNo: `PING${Date.now()}` },
    trackId: `PING${Date.now()}`.replace(/[^a-zA-Z0-9]/g, '').slice(0, 32),
  })
  const json = await postOpenApi(creds.apiUrl, QUERY_PATH, envelope)
  const code = Number(json?.code)
  const msg = String(json?.msg || json?.message || '')
  const signOk = isApiSuccess(json) || code === 400205
  return {
    ok: signOk,
    code,
    msg,
    hint: code === 400401
      ? '上游登记的应用公钥和当前私钥不是一对。请把后台「应用公钥」复制到 GlobalPay 商户后台保存；本地生成私钥不会自动同步到上游。'
      : '',
  }
}
