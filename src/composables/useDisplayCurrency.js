import { computed } from 'vue'
import { useGameCurrencyStore } from '@/stores/gameCurrency'
import { useWalletStore } from '@/stores'

export function useDisplayCurrency() {
  const fx = useGameCurrencyStore()
  const wallet = useWalletStore()

  const unit = computed(() => {
    const u = String(fx.unit || fx.displayCurrency || fx.gameCurrency || 'USDT').toUpperCase()
    return u === 'USD' ? 'USDT' : u
  })
  const isCny = computed(() => unit.value === 'CNY' || fx.gameCurrency === 'CNY' || fx.displayCurrency === 'CNY')
  const isFiat = isCny
  const preferCnyPay = isCny
  const moneyUnit = computed(() => (isCny.value ? '元' : 'USDT'))
  const symbol = computed(() => fx.symbol || (isCny.value ? '¥' : '$'))

  function lineRate(code) {
    const line = fx.lines.find((l) => l.code === code)
    return Number(line?.usdtRate) || 1
  }

  function usdtToDisplay(usdt, rate) {
    const n = Number(usdt) || 0
    const r = rate != null ? Number(rate) : (Number(fx.usdtRate) || 1)
    return Math.round(n * r * 100) / 100
  }

  function displayToUsdt(display, rate) {
    const r = rate != null ? Number(rate) : (Number(fx.usdtRate) || 1)
    if (r <= 0) return 0
    return Math.round((Number(display) || 0) / r * 100) / 100
  }

  /** 钱包展示值（单钱包：游戏钱包） */
  const mainBalanceDisplay = computed(() => usdtToDisplay(wallet.gameBalance))
  const gameWalletDisplay = computed(() => usdtToDisplay(wallet.gameBalance))

  function formatUsdt(usdt, digits = 2) {
    return `${usdtToDisplay(usdt).toFixed(digits)} ${unit.value}`
  }

  function formatDisplay(amount, digits = 2) {
    return `${Number(amount || 0).toFixed(digits)} ${unit.value}`
  }

  return {
    fx,
    unit,
    symbol,
    isCny,
    isFiat,
    preferCnyPay,
    moneyUnit,
    lineRate,
    mainBalanceDisplay,
    gameWalletDisplay,
    usdtToDisplay,
    displayToUsdt,
    formatUsdt,
    formatDisplay,
  }
}
