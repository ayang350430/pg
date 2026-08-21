/**
 * GlobalPay RSA2 签名例子（Node.js）
 *
 * 文档：https://f9hdquf2zp.apidog.io/llms.txt
 * 规范：1.1 流程与规范 / 1.2 地址与公共参数
 *
 * - 密钥：RSA 2048，PKCS8
 * - 算法：SHA256WithRSA（RSA2）
 * - 待签：剔除 sign，空字符串不参与，ASCII 升序，key=value&key=value
 * - 请求：POST application/x-www-form-urlencoded，值为 encodeURIComponent
 *
 * 运行：node backend/scripts/globalpay-sign-example.mjs
 */

import { createSign, generateKeyPairSync } from 'node:crypto'

const APP_ID = process.env.GLOBALPAY_APP_ID || 'YOUR_APP_ID'
const API_BASE = (process.env.GLOBALPAY_API || 'https://api.globalpayqs.com').replace(/\/$/, '')
const CREATE_PATH = '/api/open/v1/payin/create'

function generatePkcs8KeyPair() {
  return generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  })
}

function isEmptySignValue(value) {
  if (value == null) return true
  if (Array.isArray(value) && value.length === 0) return true
  if (typeof value === 'number' && value === 0) return true
  return String(value) === '' || String(value) === '0'
}

function stringifySignValue(value) {
  if (value != null && typeof value === 'object') {
    return JSON.stringify(value)
  }
  return String(value)
}

function buildSignString(params = {}) {
  const keys = Object.keys(params)
    .filter((k) => k !== 'sign' && k !== 'sign_str' && !isEmptySignValue(params[k]))
    .sort()
  return keys.map((k) => `${k}=${stringifySignValue(params[k])}`).join('&')
}

function signRsa2(raw, privateKeyPem) {
  const signer = createSign('RSA-SHA256')
  signer.update(String(raw || ''), 'utf8')
  signer.end()
  return signer.sign(privateKeyPem, 'base64')
}

function encodeForm(params = {}) {
  return Object.keys(params)
    .filter((k) => params[k] != null && String(params[k]) !== '')
    .map((k) => `${encodeURIComponent(k)}=${encodeURIComponent(String(params[k]))}`)
    .join('&')
}

const envKey = String(process.env.GLOBALPAY_PRIVATE_KEY || '').trim().replace(/\\n/g, '\n')
const pair = envKey
  ? { privateKey: envKey, publicKey: '' }
  : generatePkcs8KeyPair()

const content = {
  merchantTradeNo: 'M202608100001',
  notifyUrl: 'https://merchant.example.com/api/globalpay/notify',
  amount: '100.00',
  clientIp: '203.0.113.10',
  methodCode: 'YOUR_METHOD_CODE',
  userUniqueId: 'user_123456',
  language: 'en-US',
}

const payload = {
  appId: APP_ID,
  content: JSON.stringify(content),
  signType: 'RSA2',
  timestamp: String(Math.floor(Date.now() / 1000)),
  trackId: 'PAYIN202608100001',
  version: '1.0',
}
const unsigned = buildSignString(payload)
payload.sign = signRsa2(unsigned, pair.privateKey)

console.log('=== 待签名字符串 ===')
console.log(unsigned)
console.log('\n=== 请求 body（JSON 结构，实际 POST 为 form-urlencoded） ===')
console.log(JSON.stringify(payload, null, 2))
console.log('\n=== form-urlencoded ===')
console.log(encodeForm(payload))
if (pair.publicKey) {
  console.log('\n=== 本次演示生成的应用公钥（PKCS8 对应 SPKI） ===')
  console.log(pair.publicKey)
}
console.log('\n创建代收示例 URL:', `${API_BASE}${CREATE_PATH}`)
