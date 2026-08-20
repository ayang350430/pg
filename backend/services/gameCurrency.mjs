import { getGameCurrencySettings, normalizeGameCurrency, displayCurrencyMeta } from './gameCurrencySettings.mjs'

export { normalizeGameCurrency, GAME_CURRENCIES } from './gameCurrencySettings.mjs'

export function money2(n) {
  return Math.round(Number(n) * 100) / 100
}

/** 1 USDT = rate 单位目标货币 */
export async function getUsdtRate(currency) {
  const settings = await getGameCurrencySettings()
  const line = settings.lines.find((l) => l.code === normalizeGameCurrency(currency))
  return line?.usdtRate ?? 1
}

/** 游戏线货币以后台「默认游戏线」为准，前台不可切换 */
export async function resolveUserGameCurrency(user, override) {
  const settings = await getGameCurrencySettings()
  const code = normalizeGameCurrency(override || settings.defaultCurrency)
  const line = settings.lines.find((l) => l.code === code && l.enabled !== false)
  if (line) return line.code
  const fallback = settings.lines.find((l) => l.enabled !== false)
  return fallback?.code || 'USD'
}

/** USDT → 游戏线显示货币 */
export async function usdtToGameCurrency(usdt, currency) {
  const rate = await getUsdtRate(currency)
  return money2(Number(usdt || 0) * rate)
}

/** 游戏线显示货币 → USDT */
export async function gameCurrencyToUsdt(amount, currency) {
  const rate = await getUsdtRate(currency)
  if (!rate || rate <= 0) return 0
  return money2(Number(amount || 0) / rate)
}

export function currencyMeta(code) {
  const c = normalizeGameCurrency(code)
  const map = {
    USD: { symbol: '$', label: '美元', unit: 'USD' },
    CNY: { symbol: '¥', label: '人民币', unit: 'CNY' },
    HKD: { symbol: 'HK$', label: '港元', unit: 'HKD' },
  }
  return map[c] || map.USD
}

export async function formatDisplayAmount(usdt, currency) {
  const c = normalizeGameCurrency(currency)
  const display = await usdtToGameCurrency(usdt, c)
  const meta = currencyMeta(c)
  return {
    currency: c,
    usdt: money2(usdt),
    display,
    symbol: meta.symbol,
    unit: meta.unit,
    label: meta.label,
  }
}

export async function formatLedgerAmount(usdt) {
  const settings = await getGameCurrencySettings()
  const display = settings.displayCurrency
  const meta = displayCurrencyMeta(display)
  const rate = display === 'CNY'
    ? (settings.lines.find((l) => l.code === 'CNY')?.usdtRate || 1)
    : 1
  const amount = money2((Number(usdt) || 0) * rate)
  return { amount, unit: meta.unit, text: `${amount} ${meta.unit}` }
}

export async function walletDisplaySnapshot(user) {
  const settings = await getGameCurrencySettings()
  const display = settings.displayCurrency
  const currency = display === 'CNY' ? 'CNY' : 'USD'
  const rate = display === 'CNY'
    ? (settings.lines.find((l) => l.code === 'CNY')?.usdtRate || 1)
    : 1
  const gameBalanceUsdt = money2(user?.gameBalance || 0)
  const meta = displayCurrencyMeta(display)
  const shown = money2(gameBalanceUsdt * rate)
  return {
    gameCurrency: currency,
    displayCurrency: display,
    usdtRate: rate,
    symbol: meta.symbol,
    unit: meta.unit,
    label: meta.label,
    balanceUsdt: gameBalanceUsdt,
    gameBalanceUsdt,
    balanceDisplay: shown,
    gameBalanceDisplay: shown,
  }
}
