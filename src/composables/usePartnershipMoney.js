import { computed, onMounted, ref } from 'vue'
import { useGameCurrencyStore } from '@/stores/gameCurrency'
import { useDisplayCurrency } from '@/composables/useDisplayCurrency'
import api from '@/api'

const FALLBACK_CNY_PER_USDT = 7.2

function pickCnyRate(payload) {
  const d = payload?.data ?? payload ?? {}
  const candidates = [
    d.cnyPerUsdt,
    d.deposit?.cny?.cnyPerUsdt,
    d.cny?.cnyPerUsdt,
    d.lines?.find?.((l) => l.code === 'CNY')?.usdtRate,
  ]
  for (const raw of candidates) {
    const n = Number(raw)
    if (n > 1.01) return n
  }
  return 0
}

/** 合营/代理金额跟随后台「默认金额」展示（底层仍为 USDT 记账） */
export function usePartnershipMoney() {
  const fx = useGameCurrencyStore()
  const { unit, usdtToDisplay, preferCnyPay } = useDisplayCurrency()
  const paymentCnyRate = ref(0)

  const moneyUnit = computed(() => (unit.value === 'CNY' ? '元' : 'USDT'))

  const cnyRate = computed(() => {
    const line = fx.lines.find((l) => l.code === 'CNY')
    const fromLine = Number(line?.usdtRate) || 0
    if (fromLine > 1.01) return fromLine
    if (Number(paymentCnyRate.value) > 1.01) return Number(paymentCnyRate.value)
    if (fx.gameCurrency === 'CNY' && Number(fx.usdtRate) > 1.01) return Number(fx.usdtRate)
    return FALLBACK_CNY_PER_USDT
  })

  function toCny(usdt) {
    const n = Number(usdt) || 0
    return Math.round(n * cnyRate.value * 100) / 100
  }

  function toDisplay(usdt) {
    return usdtToDisplay(usdt)
  }

  /** 带符号：¥1,234.56 或 1,234.56 USDT */
  function fmt(usdt, digits = 2) {
    const n = toDisplay(usdt)
    const text = n.toLocaleString('zh-CN', {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    })
    if (preferCnyPay.value || unit.value === 'CNY') return `¥${text}`
    return `${text} USDT`
  }

  /** 仅数字（标签已含单位时用） */
  function fmtNum(usdt, digits = 2) {
    return toDisplay(usdt).toLocaleString('zh-CN', {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    })
  }

  async function ensureRate() {
    const tasks = []
    if (!fx.lines?.length) {
      tasks.push(fx.fetchLines().catch(() => {}))
    }
    if (!(Number(paymentCnyRate.value) > 1.01)) {
      tasks.push(
        api.getPaymentInfo()
          .then((res) => {
            const rate = pickCnyRate(res)
            if (rate > 1.01) paymentCnyRate.value = rate
          })
          .catch(() => {}),
      )
    }
    if (tasks.length) await Promise.all(tasks)
  }

  onMounted(() => {
    ensureRate()
  })

  return {
    fx,
    unit,
    moneyUnit,
    cnyRate,
    toCny,
    toDisplay,
    fmt,
    fmtNum,
    ensureRate,
  }
}
