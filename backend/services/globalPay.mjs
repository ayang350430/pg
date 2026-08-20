import { createHash } from 'node:crypto'

export const DEFAULT_GLOBALPAY_API = 'https://api.globalpayqs.com'
const CREATE_PATH = '/api/v1/payin/order/create'

function isEmptySignValue(value) {
  if (value == null) return true
  if (Array.isArray(value)) return value.length === 0
  if (typeof value === 'number') return value === 0
  const s = String(value).trim()
  return s === '' || s === '0' || s === '0.0'
}

/** GlobalPay：参数 ASCII 排序后拼接，末尾直接接密钥，再 MD5。空值 / 0 不参与。 */
export function signGlobalPay(params = {}, secret = '') {
  const keys = Object.keys(params)
    .filter((k) => k !== 'sign' && k !== 'sign_type' && !isEmptySignValue(params[k]))
    .sort()
  const raw = keys.map((k) => `${k}=${params[k]}`).join('&') + String(secret || '')
  return createHash('md5').update(raw).digest('hex')
}

export function verifyGlobalPaySign(params = {}, secret = '') {
  const got = String(params?.sign || '').trim().toLowerCase()
  if (!got) return false
  return signGlobalPay(params, secret) === got
}

function normalizeApiBase(url) {
  const v = String(url || '').trim().replace(/\/$/, '')
  return v || DEFAULT_GLOBALPAY_API
}

export async function createGlobalPayOrder({
  apiUrl,
  merchantId,
  secretKey,
  merchantTradeNo,
  amount,
  notifyUrl,
  clientIp,
  userUniqueId,
  userMobileNumber,
  language = 'zh-cn',
} = {}) {
  const uid = Number(merchantId)
  const key = String(secretKey || '').trim()
  if (!uid || !key) throw new Error('商户通道未配置商户号或密钥')
  const notify = String(notifyUrl || '').trim()
  if (!notify) throw new Error('商户通道回调地址无效')

  const payload = {
    time: Math.floor(Date.now() / 1000),
    uid,
    merchantTradeNo: String(merchantTradeNo),
    notifyUrl: notify,
    amount: String(amount),
    language: String(language || 'zh-cn'),
  }
  const mobile = String(userMobileNumber || '').replace(/\D/g, '')
  if (mobile && mobile !== '0') payload.userMobileNumber = mobile
  const ip = String(clientIp || '').trim()
  if (ip) payload.clientIp = ip
  const uniq = String(userUniqueId || '').trim()
  if (uniq) payload.userUniqueId = uniq
  payload.sign = signGlobalPay(payload, key)

  const endpoint = `${normalizeApiBase(apiUrl)}${CREATE_PATH}`
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), 20000)
  let json
  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(payload),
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

  if (Number(json?.code) !== 0 || !json?.data) {
    const hint = String(json?.msg || json?.message || '创建支付订单失败').trim()
    throw new Error(hint || '创建支付订单失败')
  }

  const data = json.data
  return {
    platformTradeNo: String(data.platformTradeNo || ''),
    merchantTradeNo: String(data.merchantTradeNo || merchantTradeNo),
    payUrl: String(data.payUrl || '').trim(),
    deepLink: String(data.deepLink || '').trim(),
  }
}

export async function queryGlobalPayOrder({
  apiUrl,
  merchantId,
  secretKey,
  merchantTradeNo,
  platformTradeNo,
} = {}) {
  const uid = Number(merchantId)
  const key = String(secretKey || '').trim()
  if (!uid || !key) throw new Error('商户通道未配置商户号或密钥')
  const payload = { time: Math.floor(Date.now() / 1000), uid }
  if (merchantTradeNo) payload.merchantTradeNo = String(merchantTradeNo)
  if (platformTradeNo) payload.platformTradeNo = String(platformTradeNo)
  if (!payload.merchantTradeNo && !payload.platformTradeNo) {
    throw new Error('缺少商户订单号')
  }
  payload.sign = signGlobalPay(payload, key)
  const endpoint = `${normalizeApiBase(apiUrl)}/api/v1/payin/order/query`
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(payload),
  })
  const text = await res.text()
  let json
  try {
    json = JSON.parse(text)
  } catch {
    throw new Error(`支付查询响应异常（HTTP ${res.status}）`)
  }
  if (Number(json?.code) !== 0 || !json?.data) {
    throw new Error(String(json?.msg || json?.message || '查询支付订单失败'))
  }
  const data = json.data
  return {
    platformTradeNo: String(data.platformTradeNo || platformTradeNo || ''),
    merchantTradeNo: String(data.merchantTradeNo || merchantTradeNo || ''),
    orderMoney: String(data.orderMoney || ''),
    orderStatus: Number(data.orderStatus ?? data.order_status),
    curType: data.curType,
    createTime: data.createTime,
    updateTime: data.updateTime,
  }
}
