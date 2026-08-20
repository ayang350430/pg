import { ref, computed } from 'vue'
import { defineStore } from 'pinia'
import api from '@/api'

function mapUnit(raw) {
  const u = String(raw || '').toUpperCase()
  if (u === 'USD') return 'USDT'
  return u || 'USDT'
}

export const useGameCurrencyStore = defineStore('gameCurrency', () => {
  const lines = ref([])
  const displayCurrency = ref('USDT')
  const gameCurrency = ref('USD')
  const usdtRate = ref(1)
  const symbol = ref('$')
  const unit = ref('USDT')
  const label = ref('USDT')
  const balanceDisplay = ref(0)
  const gameBalanceDisplay = ref(0)
  const loading = ref(false)

  const activeLine = computed(() => lines.value.find((l) => l.code === gameCurrency.value) || null)

  function applyDisplay(data = {}) {
    const display = String(data.displayCurrency || data.display?.currency || displayCurrency.value || 'USDT').toUpperCase()
    const list = data.lines || lines.value
    if (display === 'CNY') {
      const line = list.find((l) => l.code === 'CNY')
      const rate = Number(data.display?.usdtRate ?? data.usdtRate ?? line?.usdtRate) || 7.25
      displayCurrency.value = 'CNY'
      gameCurrency.value = 'CNY'
      usdtRate.value = rate
      symbol.value = data.display?.symbol || data.symbol || '¥'
      unit.value = 'CNY'
      label.value = data.display?.label || data.label || line?.label || '人民币'
      return
    }
    displayCurrency.value = 'USDT'
    gameCurrency.value = 'USD'
    usdtRate.value = 1
    symbol.value = data.display?.symbol || data.symbol || '$'
    unit.value = 'USDT'
    label.value = 'USDT'
  }

  function applySnapshot(data = {}) {
    if (data.displayCurrency || data.display?.currency) {
      applyDisplay(data)
    } else {
      if (data.gameCurrency) gameCurrency.value = data.gameCurrency
      if (data.usdtRate != null) usdtRate.value = Number(data.usdtRate) || 1
      if (data.symbol) symbol.value = data.symbol
      if (data.unit) unit.value = mapUnit(data.unit)
      if (data.label) label.value = data.label
      if (unit.value === 'USDT' && gameCurrency.value === 'USD') {
        displayCurrency.value = 'USDT'
      } else if (gameCurrency.value === 'CNY') {
        displayCurrency.value = 'CNY'
      }
    }
    if (data.balanceDisplay != null) balanceDisplay.value = Number(data.balanceDisplay) || 0
    if (data.gameBalanceDisplay != null) gameBalanceDisplay.value = Number(data.gameBalanceDisplay) || 0
  }

  function applyDefaultLine(data = {}) {
    applyDisplay(data)
  }

  async function fetchLines() {
    const res = await api.getGameLines()
    lines.value = res.data?.lines || []
    applyDefaultLine(res.data || {})
    return lines.value
  }

  /** @deprecated 线路由后台默认配置，前台不可切换 */
  async function setCurrency(_code) {
    return fetchLines()
  }

  return {
    lines,
    displayCurrency,
    gameCurrency,
    usdtRate,
    symbol,
    unit,
    label,
    balanceDisplay,
    gameBalanceDisplay,
    loading,
    activeLine,
    applySnapshot,
    fetchLines,
    setCurrency,
  }
})
