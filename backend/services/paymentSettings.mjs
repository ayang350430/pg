import { queryOne, execute } from '../db.mjs'
import { config } from '../config.mjs'
import { getGameCurrencySettings } from './gameCurrencySettings.mjs'
import { DEFAULT_GLOBALPAY_API } from './globalPay.mjs'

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
      merchantId: '2100',
      secretKey: 'RxddxDRFmAMbMuvDDcACxdvAffvItNeh',
      note: '请按页面完成支付，到账后自动入账',
    },
  },
}

function isLikelyImageUrl(src) {
  const v = String(src || '').trim()
  if (!v) return false
  if (v.startsWith('data:image')) return true
  if (/\.(png|jpe?g|webp|gif|svg)(\?|#|$)/i.test(v)) return true
  if (v.startsWith('/uploads/') || v.startsWith('/static/')) return true
  return false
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
      merchant: {
        enabled: merchant.enabled === true,
        provider: String(merchant.provider || base.cny.merchant.provider).trim() || base.cny.merchant.provider,
        apiUrl: String(merchant.apiUrl || '').trim() || base.cny.merchant.apiUrl,
        merchantId: String(merchant.merchantId || '').trim() || base.cny.merchant.merchantId,
        secretKey: String(merchant.secretKey || '').trim() || base.cny.merchant.secretKey,
        note: String(merchant.note || base.cny.merchant.note).trim(),
      },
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

export async function resolveCnyPerUsdt() {
  try {
    const fx = await getGameCurrencySettings()
    const line = fx.lines.find((l) => l.code === 'CNY')
    if (line?.usdtRate > 0) return line.usdtRate
  } catch { /* ignore */ }
  return Number(process.env.CNY_PER_USDT || 7.2)
}

export function isQrChannelReady(item = {}, qrcodeEnabled = true) {
  return qrcodeEnabled !== false && item?.enabled !== false && !!(item?.payload || item?.url)
}

export function isMerchantChannelReady(settings) {
  const s = normalizePaymentSettings(settings)
  const m = s.cny.merchant
  return m.enabled === true
    && String(m.merchantId || '').trim().length > 0
    && String(m.secretKey || '').trim().length > 0
}

export async function toPublicDepositConfig(settings, paymentInfo = {}) {
  const s = normalizePaymentSettings(settings)
  const cnyPerUsdt = await resolveCnyPerUsdt()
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
    const settings = await getPaymentSettings()
    applyPaymentSettings(settings)
  } catch {
    applyPaymentSettings(DEFAULT_PAYMENT_SETTINGS)
  }
}

export async function ensurePaymentSettings() {
  const row = await queryOne('SELECT setting_key FROM site_settings WHERE setting_key = ?', [SETTING_KEY])
  if (!row) {
    await savePaymentSettings(DEFAULT_PAYMENT_SETTINGS)
    return
  }
  await hydratePaymentSettings()
}
