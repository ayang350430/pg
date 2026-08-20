import {
  getGameCurrencySettings,
  saveGameCurrencySettings,
  GAME_CURRENCIES,
  normalizeGameCurrencySettings,
} from './gameCurrencySettings.mjs'

const DAY_MS = 24 * 60 * 60 * 1000
const CHECK_MS = 60 * 60 * 1000
const FETCH_TIMEOUT_MS = 12000

let workerTimer = null
let syncing = false

function roundRate(n) {
  return Math.round(Number(n) * 10000) / 10000
}

async function fetchJson(url, options = {}) {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS)
  try {
    const res = await fetch(url, { ...options, signal: ctrl.signal })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    return await res.json()
  } finally {
    clearTimeout(timer)
  }
}

/** 从 CoinGecko 拉 USDT 对 CNY/HKD/USD 市价 */
async function fetchFromCoinGecko() {
  const data = await fetchJson(
    'https://api.coingecko.com/api/v3/simple/price?ids=tether&vs_currencies=cny,hkd,usd',
    { headers: { accept: 'application/json' } },
  )
  const t = data?.tether
  if (!t?.cny || !t?.hkd) throw new Error('CoinGecko 返回不完整')
  return {
    source: 'coingecko',
    rates: {
      USD: 1,
      CNY: roundRate(t.cny),
      HKD: roundRate(t.hkd),
    },
  }
}

/** 备用：Frankfurter（USD 基准） */
async function fetchFromFrankfurter() {
  const data = await fetchJson('https://api.frankfurter.app/latest?from=USD&to=CNY,HKD')
  const r = data?.rates
  if (!r?.CNY || !r?.HKD) throw new Error('Frankfurter 返回不完整')
  return {
    source: 'frankfurter',
    rates: {
      USD: 1,
      CNY: roundRate(r.CNY),
      HKD: roundRate(r.HKD),
    },
  }
}

export async function fetchMarketUsdtRates() {
  try {
    return await fetchFromCoinGecko()
  } catch (err) {
    console.warn('[fx-sync] coingecko failed:', err?.message || err)
    return fetchFromFrankfurter()
  }
}

/**
 * 每日同步市场汇率：未手动锁定的线路自动写入 usdtRate。
 * @returns {{ skipped, reason?, source?, rates?, settings, updatedCodes? }}
 */
export async function syncGameCurrencyRates({ force = false } = {}) {
  if (syncing) {
    return { skipped: true, reason: 'in_progress', settings: await getGameCurrencySettings() }
  }

  syncing = true
  try {
    const current = normalizeGameCurrencySettings(await getGameCurrencySettings())
    const lastFetch = current.rateFetchedAt ? new Date(current.rateFetchedAt).getTime() : 0
    const stale = !lastFetch || Date.now() - lastFetch >= DAY_MS

    if (!force && !stale) {
      return { skipped: true, reason: 'already_synced_today', settings: current }
    }

    const market = await fetchMarketUsdtRates()
    const updatedCodes = []

    const lines = current.lines.map((line) => {
      const marketRate = line.code === 'USD' ? 1 : market.rates[line.code]
      if (!marketRate || marketRate <= 0) return { ...line, marketRate: line.marketRate ?? line.usdtRate }

      const next = {
        ...line,
        marketRate,
      }

      if (!line.rateManual) {
        if (Math.abs((line.usdtRate || 0) - marketRate) >= 0.0001) {
          updatedCodes.push(line.code)
        }
        next.usdtRate = marketRate
      }

      return next
    })

    const saved = await saveGameCurrencySettings({
      defaultCurrency: current.defaultCurrency,
      rateFetchedAt: new Date().toISOString(),
      rateSource: market.source,
      lines,
    }, { fromSync: true })

    console.log('[fx-sync] updated', {
      source: market.source,
      rates: market.rates,
      updatedCodes,
      manual: lines.filter((l) => l.rateManual).map((l) => l.code),
    })

    return {
      skipped: false,
      source: market.source,
      rates: market.rates,
      updatedCodes,
      settings: saved,
    }
  } finally {
    syncing = false
  }
}

export function startGameCurrencyRateWorker() {
  if (workerTimer) return

  const tick = () => {
    syncGameCurrencyRates({ force: false }).catch((err) => {
      console.warn('[fx-sync] worker', err?.message || err)
    })
  }

  tick()
  workerTimer = setInterval(tick, CHECK_MS)
  if (typeof workerTimer.unref === 'function') workerTimer.unref()
}
