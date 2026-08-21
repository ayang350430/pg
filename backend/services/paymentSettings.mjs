import { queryOne, execute } from '../db.mjs'
import { config } from '../config.mjs'
import { getGameCurrencySettings } from './gameCurrencySettings.mjs'
import { DEFAULT_GLOBALPAY_API, DEFAULT_GLOBALPAY_APP_ID, DEFAULT_GLOBALPAY_SECRET, resolveMerchantCreds, canSignWithPrivateKey, generatePkcs8KeyPair, publicKeyFromPrivate, pingGlobalPaySign } from './globalPay.mjs'

const SETTING_KEY = 'payment_deposit'

export const DEFAULT_PAYMENT_SETTINGS = {
  usdt: {
    enabled: true,
    minDeposit: 10,
  },
  cny: {
    enabled: true,
    mode: 'qrcode',
    minDeposit: 50,
    qrcode: {
      enabled: true,
      wechat: { url: '', payload: '', label: '微信支付', enabled: true },
      alipay: { url: '', payload: '', label: '支付宝', enabled: true },
    },
    merchant: {
      enabled: false,
      provider: 'GlobalPay',
      apiUrl: DEFAULT_GLOBALPAY_API,
      merchantId: DEFAULT_GLOBALPAY_APP_ID,
      secretKey: DEFAULT_GLOBALPAY_SECRET,
      privateKey: '',
      merchantPublicKey: '',
      platformPublicKey: '',
      methodCode: '',
      methods: [],
      payCurrency: '',
      note: '请按页面完成支付，到账后自动入账',
    },
  },
}

export const DEFAULT_USD_PAY_METHODS = [
  { code: 'ApplePay', label: 'ApplePay', enabled: true, currency: 'USD' },
  { code: 'GooglePay', label: 'GooglePay', enabled: true, currency: 'USD' },
  { code: 'PayPal', label: 'PayPal', enabled: true, currency: 'USD' },
  { code: 'Venmo', label: 'Venmo', enabled: true, currency: 'USD' },
  { code: 'Cash', label: 'Cash', enabled: true, currency: 'USD' },
]

export const MERCHANT_PAY_CURRENCIES = ['USD', 'CNY', 'HKD', 'BRL']

function isLikelyImageUrl(src) {
  const v = String(src || '').trim()
  if (!v) return false
  if (v.startsWith('data:image')) return true
  if (/\.(png|jpe?g|webp|gif|svg)(\?|#|$)/i.test(v)) return true
  if (v.startsWith('/uploads/') || v.startsWith('/static/')) return true
  return false
}

const LEGACY_MERCHANT_IDS = new Set(['2100', 'KQ0ESP8ETYEABGS81G6WSEIO7PTWYPKM'])
const LEGACY_MD5_KEY = 'RxddxDRFmAMbMuvDDcACxdvAffvItNeh'

function normalizeMerchantPayCurrency(raw) {
  const v = String(raw || '').trim().toUpperCase()
  if (v === 'USDT') return 'USD'
  if (v === 'USD' || v === 'BRL' || v === 'CNY' || v === 'HKD') return v
  return ''
}

function normalizePayMethodItem(item = {}, fallbackCurrency = '') {
  const code = String(item?.code || item?.methodCode || '').trim()
  if (!code) return null
  return {
    code,
    label: String(item?.label || code).trim() || code,
    enabled: item?.enabled !== false,
    currency: normalizeMerchantPayCurrency(item?.currency || item?.payCurrency) || fallbackCurrency || '',
  }
}

function looksLikeCurrencyCode(code) {
  return /^(USD|USDT|CNY|BRL|EUR|HKD)$/i.test(String(code || '').trim())
}

function looksLikeUsdMethod(code) {
  return /APPLEPAY|GOOGLEPAY|PAYPAL|VENMO|^CASH$|USD|USDT|DOLLAR/i.test(String(code || '').trim())
}

function normalizeMerchantMethods(merchant = {}) {
  const fallback = normalizeMerchantPayCurrency(merchant.payCurrency)
  const fromList = (Array.isArray(merchant.methods) ? merchant.methods : [])
    .map((item) => normalizePayMethodItem(item, fallback))
    .filter(Boolean)
  const legacy = String(merchant.methodCode || '').trim()
  let methods = fromList
  if (!methods.length) {
    if (!legacy || looksLikeCurrencyCode(legacy)) {
      methods = DEFAULT_USD_PAY_METHODS.map((item) => ({ ...item }))
    } else {
      methods = [{
        code: legacy,
        label: legacy,
        enabled: true,
        currency: fallback || (looksLikeUsdMethod(legacy) ? 'USD' : ''),
      }]
    }
  }
  methods = methods.map((item) => ({
    ...item,
    currency: item.currency || fallback || (looksLikeUsdMethod(item.code) ? 'USD' : 'USD'),
  }))
  const enabled = methods.filter((item) => item.enabled !== false)
  return {
    methods,
    methodCode: enabled[0]?.code || methods[0]?.code || '',
  }
}

function normalizeMerchant(merchant = {}, base = DEFAULT_PAYMENT_SETTINGS.cny.merchant) {
  let merchantId = String(merchant.merchantId || '').trim()
  let secretKey = String(merchant.secretKey || '').trim()
  if (!merchantId || LEGACY_MERCHANT_IDS.has(merchantId)) merchantId = base.merchantId
  if (!secretKey || secretKey === LEGACY_MD5_KEY) secretKey = base.secretKey
  if (secretKey === merchantId && merchantId === DEFAULT_GLOBALPAY_APP_ID) {
    secretKey = DEFAULT_GLOBALPAY_SECRET
  }
  let payCurrency = normalizeMerchantPayCurrency(merchant.payCurrency)
  if (!payCurrency && looksLikeCurrencyCode(merchant.methodCode)) {
    payCurrency = normalizeMerchantPayCurrency(merchant.methodCode) || 'USD'
  }
  const { methods, methodCode } = normalizeMerchantMethods({ ...merchant, payCurrency })
  if (!payCurrency) payCurrency = methods.find((item) => item.currency)?.currency || 'USD'
  return {
    enabled: merchant.enabled === true,
    provider: String(merchant.provider || base.provider).trim() || base.provider,
    apiUrl: String(merchant.apiUrl || '').trim() || base.apiUrl,
    merchantId,
    secretKey,
    privateKey: String(merchant.privateKey || '').trim(),
    merchantPublicKey: String(merchant.merchantPublicKey || '').trim(),
    platformPublicKey: String(merchant.platformPublicKey || '').trim(),
    methodCode,
    methods,
    payCurrency,
    note: String(merchant.note || base.note).trim(),
  }
}

function normalizeQr(item, fallbackLabel) {
  const url = String(item?.url || '').trim()
  let payload = String(item?.payload || '').trim()
  if (!payload && url && !isLikelyImageUrl(url)) payload = url
  return {
    url: isLikelyImageUrl(url) ? url : '',
    payload,
    label: String(item?.label || fallbackLabel).trim() || fallbackLabel,
    enabled: item?.enabled !== false,
  }
}

export function normalizePaymentSettings(raw = {}) {
  const base = DEFAULT_PAYMENT_SETTINGS
  const usdt = raw.usdt || {}
  const cny = raw.cny || {}
  const qrcode = cny.qrcode || {}
  const merchant = cny.merchant || {}
  const mode = cny.mode === 'merchant' ? 'merchant' : 'qrcode'

  return {
    usdt: {
      enabled: usdt.enabled !== false,
      minDeposit: Math.max(1, Number(usdt.minDeposit ?? base.usdt.minDeposit) || base.usdt.minDeposit),
    },
    cny: {
      enabled: cny.enabled !== false,
      mode,
      minDeposit: Math.max(1, Number(cny.minDeposit ?? base.cny.minDeposit) || base.cny.minDeposit),
      qrcode: {
        enabled: qrcode.enabled !== false,
        wechat: normalizeQr(qrcode.wechat, '微信支付'),
        alipay: normalizeQr(qrcode.alipay, '支付宝'),
      },
      merchant: normalizeMerchant(merchant, base.cny.merchant),
    },
  }
}

export function applyPaymentSettings(settings) {
  const normalized = normalizePaymentSettings(settings)
  config.payment.depositSettings = normalized
  return normalized
}

export async function getPaymentSettings() {
  const row = await queryOne('SELECT setting_value FROM site_settings WHERE setting_key = ?', [SETTING_KEY])
  let raw = row?.setting_value
  if (typeof raw === 'string') {
    try { raw = JSON.parse(raw) } catch { raw = null }
  }
  if (raw && typeof raw === 'object') {
    return normalizePaymentSettings(raw)
  }
  return normalizePaymentSettings(DEFAULT_PAYMENT_SETTINGS)
}

export async function getMerchantPayRates() {
  let cny = Number(process.env.CNY_PER_USDT || 7.2)
  let hkd = 7.85
  try {
    const fx = await getGameCurrencySettings()
    const cnyLine = fx.lines.find((l) => l.code === 'CNY')
    const hkdLine = fx.lines.find((l) => l.code === 'HKD')
    if (cnyLine?.usdtRate > 0) cny = cnyLine.usdtRate
    if (hkdLine?.usdtRate > 0) hkd = hkdLine.usdtRate
  } catch { /* ignore */ }
  return {
    USD: 1,
    CNY: cny,
    HKD: hkd,
    BRL: Number(config.payment.brlPerUsdt) || 5.5,
  }
}

export async function resolveCnyPerUsdt() {
  const rates = await getMerchantPayRates()
  return rates.CNY
}

export function inferMerchantPayCurrency(merchant = {}) {
  const explicit = normalizeMerchantPayCurrency(merchant.payCurrency)
  if (explicit) return explicit
  const methodCurrency = (Array.isArray(merchant.methods) ? merchant.methods : [])
    .map((item) => normalizeMerchantPayCurrency(item?.currency))
    .find(Boolean)
  if (methodCurrency) return methodCurrency
  const codes = [
    merchant.methodCode,
    ...(Array.isArray(merchant.methods) ? merchant.methods.map((item) => item?.code) : []),
  ].join(' ')
  if (/USDT|USD|DOLLAR|APPLEPAY|GOOGLEPAY|PAYPAL|VENMO|\bCASH\b/i.test(codes)) return 'USD'
  if (/BRL|PIX|REAL/.test(codes)) return 'BRL'
  if (/HKD/.test(codes)) return 'HKD'
  if (/CNY|RMB|WECHAT|ALIPAY|UNION/.test(codes)) return 'CNY'
  return 'CNY'
}

export function resolveMerchantMethodCode(settings, requested = '') {
  const merchant = normalizePaymentSettings(settings).cny.merchant
  const enabled = (merchant.methods || []).filter((item) => item.enabled !== false).map((item) => item.code)
  const req = String(requested || '').trim()
  if (req && enabled.includes(req)) return req
  return enabled[0] || merchant.methodCode || ''
}

export function resolveMerchantPayCurrency(settings, requested = '') {
  const merchant = normalizePaymentSettings(settings).cny.merchant
  const methodCode = resolveMerchantMethodCode(settings, requested)
  const method = (merchant.methods || []).find((item) => item.code === methodCode)
  return normalizeMerchantPayCurrency(method?.currency) || inferMerchantPayCurrency(merchant)
}

export async function resolveMerchantPayAmount(usdtAmount, settings, requestedMethod = '') {
  const currency = resolveMerchantPayCurrency(settings, requestedMethod)
  const rates = await getMerchantPayRates()
  const rate = Number(rates[currency]) || 1
  const amount = Math.round((Number(usdtAmount) || 0) * rate * 100) / 100
  return { currency, amount, rate }
}

export function isQrChannelReady(item = {}, qrcodeEnabled = true) {
  return qrcodeEnabled !== false && item?.enabled !== false && !!(item?.payload || item?.url)
}

export function isMerchantChannelReady(settings) {
  const s = normalizePaymentSettings(settings)
  const m = s.cny.merchant
  if (m.enabled !== true) return false
  const creds = resolveMerchantCreds(m)
  return !!creds.appId && !!creds.privateKey && !!(resolveMerchantMethodCode(s) || creds.methodCode)
}

export async function toPublicDepositConfig(settings, paymentInfo = {}) {
  const s = normalizePaymentSettings(settings)
  const payRates = await getMerchantPayRates()
  const cnyPerUsdt = payRates.CNY
  const qrOn = s.cny.qrcode.enabled !== false
  return {
    usdt: {
      enabled: s.usdt.enabled,
      minDeposit: s.usdt.minDeposit,
      address: paymentInfo.address || config.payment.address,
      network: paymentInfo.network || config.payment.network,
      currency: paymentInfo.currency || config.payment.currency,
      brlPerUsdt: paymentInfo.brlPerUsdt || config.payment.brlPerUsdt,
      orderExpireMinutes: paymentInfo.orderExpireMinutes || config.payment.orderExpireMinutes,
    },
    cny: {
      enabled: s.cny.enabled,
      mode: s.cny.mode,
      minDeposit: s.cny.minDeposit,
      cnyPerUsdt,
      payRates,
      rateSource: 'game_currency_lines',
      qrcode: {
        enabled: qrOn,
        wechat: {
          url: s.cny.qrcode.wechat.payload ? '' : s.cny.qrcode.wechat.url,
          payload: s.cny.qrcode.wechat.payload,
          label: s.cny.qrcode.wechat.label,
          enabled: qrOn && s.cny.qrcode.wechat.enabled !== false,
          ready: isQrChannelReady(s.cny.qrcode.wechat, qrOn),
        },
        alipay: {
          url: s.cny.qrcode.alipay.payload ? '' : s.cny.qrcode.alipay.url,
          payload: s.cny.qrcode.alipay.payload,
          label: s.cny.qrcode.alipay.label,
          enabled: qrOn && s.cny.qrcode.alipay.enabled !== false,
          ready: isQrChannelReady(s.cny.qrcode.alipay, qrOn),
        },
      },
      merchant: {
        enabled: s.cny.merchant.enabled,
        ready: isMerchantChannelReady(s),
        provider: s.cny.merchant.provider,
        note: s.cny.merchant.note,
        methods: (s.cny.merchant.methods || [])
          .filter((item) => item.enabled !== false && item.code)
          .map((item) => {
            const currency = item.currency || s.cny.merchant.payCurrency || 'USD'
            return {
              code: item.code,
              label: item.label || item.code,
              currency,
              rate: Number(payRates[currency]) || 1,
            }
          }),
      },
    },
  }
}

export function toAdminPaymentSettings(settings) {
  return normalizePaymentSettings(settings)
}

export async function savePaymentSettings(data = {}) {
  const current = await getPaymentSettings()
  const draft = normalizePaymentSettings({
    usdt: { ...current.usdt, ...(data.usdt || {}) },
    cny: {
      ...current.cny,
      ...(data.cny || {}),
      qrcode: {
        ...current.cny.qrcode,
        ...(data.cny?.qrcode || {}),
        wechat: { ...current.cny.qrcode.wechat, ...(data.cny?.qrcode?.wechat || {}) },
        alipay: { ...current.cny.qrcode.alipay, ...(data.cny?.qrcode?.alipay || {}) },
      },
      merchant: { ...current.cny.merchant, ...(data.cny?.merchant || {}) },
    },
  })

  if (draft.cny.merchant.enabled) {
    draft.cny.enabled = true
  }

  const next = draft
  const payload = JSON.stringify(next)
  const existing = await queryOne('SELECT setting_key FROM site_settings WHERE setting_key = ?', [SETTING_KEY])
  if (existing) {
    await execute('UPDATE site_settings SET setting_value = ? WHERE setting_key = ?', [payload, SETTING_KEY])
  } else {
    await execute('INSERT INTO site_settings (setting_key, setting_value) VALUES (?, ?)', [SETTING_KEY, payload])
  }
  applyPaymentSettings(next)
  return toAdminPaymentSettings(next)
}

export async function hydratePaymentSettings() {
  try {
    const row = await queryOne('SELECT setting_value FROM site_settings WHERE setting_key = ?', [SETTING_KEY])
    let raw = row?.setting_value
    if (typeof raw === 'string') {
      try { raw = JSON.parse(raw) } catch { raw = null }
    }
    const settings = normalizePaymentSettings(raw || DEFAULT_PAYMENT_SETTINGS)
    applyPaymentSettings(settings)
    const hadMethods = Array.isArray(raw?.cny?.merchant?.methods) && raw.cny.merchant.methods.length
    const oldCode = String(raw?.cny?.merchant?.methodCode || '').trim()
    if (row && !hadMethods && (!oldCode || looksLikeCurrencyCode(oldCode))) {
      await execute('UPDATE site_settings SET setting_value = ? WHERE setting_key = ?', [JSON.stringify(settings), SETTING_KEY])
    }
  } catch {
    applyPaymentSettings(DEFAULT_PAYMENT_SETTINGS)
  }
}

export async function ensurePaymentSettings() {
  const row = await queryOne('SELECT setting_key FROM site_settings WHERE setting_key = ?', [SETTING_KEY])
  if (!row) {
    await savePaymentSettings(DEFAULT_PAYMENT_SETTINGS)
  } else {
    await hydratePaymentSettings()
  }
  await ensureMerchantRsaKeys({ force: false })
}

/**
 * force=false：只根据现有私钥补全应用公钥，绝不自动换钥。
 * force=true：覆盖私钥（必须把新应用公钥登记到 GlobalPay，否则上游返回 400401）。
 */
export async function ensureMerchantRsaKeys({ force = false } = {}) {
  const settings = await getPaymentSettings()
  const merchant = settings.cny.merchant
  const current = String(merchant.privateKey || '').trim()
  const usable = current && canSignWithPrivateKey(current)

  if (!force) {
    if (!usable) return settings
    let publicKey = String(merchant.merchantPublicKey || '').trim()
    if (!publicKey) {
      try { publicKey = publicKeyFromPrivate(current) } catch { publicKey = '' }
    }
    if (publicKey && publicKey !== merchant.merchantPublicKey) {
      return savePaymentSettings({
        cny: { merchant: { ...merchant, merchantPublicKey: publicKey } },
      })
    }
    return settings
  }

  const pair = generatePkcs8KeyPair()
  const next = await savePaymentSettings({
    cny: {
      merchant: {
        ...merchant,
        privateKey: pair.privateKey,
        merchantPublicKey: pair.publicKey,
      },
    },
  })
  console.warn('[globalpay-rsa] PKCS8 key written', {
    rotated: Boolean(current),
    publicKeyPreview: String(pair.publicKey).slice(0, 40),
  })
  return next
}

export async function testMerchantRsaSign() {
  const settings = await getPaymentSettings()
  return pingGlobalPaySign(settings.cny.merchant)
}
