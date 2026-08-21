<script setup>
import { ref, computed, onMounted, watch, onUnmounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useWalletStore, useAuthStore } from '@/stores'
import { useDisplayCurrency } from '@/composables/useDisplayCurrency'
import PageNavbar from '@/components/PageNavbar.vue'
import EmptyState from '@/components/EmptyState.vue'
import PayerBindModal from '@/components/PayerBindModal.vue'
import api from '@/api'
import { copyToClipboard } from '@/utils/clipboard'
import { needsPayerBind, isPayerBindError } from '@/utils/payer'
import { rememberDepositOrder } from '@/utils/depositOrder'
import { useDepositResult } from '@/composables/useDepositResult'

const route = useRoute()
const router = useRouter()
const { t } = useI18n()
const wallet = useWalletStore()
const auth = useAuthStore()
const {
  fx, unit, preferCnyPay, isFiat, lineRate,
  mainBalanceDisplay, gameWalletDisplay,
  usdtToDisplay, displayToUsdt, formatUsdt,
} = useDisplayCurrency()

const tab = ref('withdraw')
const selectedOption = ref(null)
const amount = ref('')
const usdtAddress = ref('')
const depositOrder = ref(null)
const withdrawOrder = ref(null)
const message = ref('')
const messageTone = ref('ok')
const loading = ref(false)
const bindOpen = ref(false)
const pendingMerchant = ref(false)
const claimGift = ref(true)
const paymentConfig = ref(null)
const payCurrencyType = ref('usdt')
const cnySubMode = ref('qrcode')
const cnyQrChannel = ref('wechat')
let pollTimer = null
const { showDepositFail, showDepositSuccess } = useDepositResult()

const depositCfg = computed(() => paymentConfig.value?.deposit || null)

/** 充值档位/输入框是否按展示货币显示（默认游戏线或已选人民币支付） */
const amountShowsFiat = computed(() => isFiat.value || payCurrencyType.value === 'cny')

const amountUnit = computed(() => {
  if (payCurrencyType.value === 'cny' && cnySubMode.value === 'merchant' && activeMerchantMethod.value) {
    return String(activeMerchantMethod.value.currency || 'USD').toUpperCase()
  }
  if (payCurrencyType.value === 'cny') return 'CNY'
  return unit.value
})

const amountRate = computed(() => {
  if (payCurrencyType.value === 'cny' && cnySubMode.value === 'merchant') {
    const method = activeMerchantMethod.value
    const currency = String(method?.currency || 'USD').toUpperCase()
    return Number(method?.rate) || Number(payRates.value[currency]) || 1
  }
  if (payCurrencyType.value === 'cny' && fx.gameCurrency !== 'CNY') {
    return lineRate('CNY') || depositCfg.value?.cny?.cnyPerUsdt || 7.2
  }
  return Number(fx.usdtRate) || 1
})

const amountLabel = computed(() => `金额 (${amountUnit.value})`)

function toAmountDisplay(usdt) {
  return amountShowsFiat.value ? usdtToDisplay(usdt, amountRate.value) : Number(usdt)
}

function inputToUsdt(display) {
  return amountShowsFiat.value ? displayToUsdt(display, amountRate.value) : Number(display)
}

const walletTabs = [
  { id: 'withdraw', labelKey: 'wallet.withdraw', glyph: '↗' },
  { id: 'history', labelKey: 'wallet.history', iconClass: 'icon-edit' },
]

function resolveWalletTab(raw) {
  return raw === 'history' ? 'history' : 'withdraw'
}

const depositHint = computed(() => {
  if (payCurrencyType.value === 'cny') return t('wallet.depositHintCny')
  return t('wallet.depositHintUsdt')
})

const minDeposit = computed(() => {
  const usdtMin = payCurrencyType.value === 'cny'
    ? (depositCfg.value?.cny?.minDeposit || 50)
    : (depositCfg.value?.usdt?.minDeposit || 10)
  return amountShowsFiat.value ? usdtToDisplay(usdtMin, amountRate.value) : usdtMin
})

const minWithdrawUsdt = 20
const minWithdrawDisplay = computed(() => (isFiat.value ? usdtToDisplay(minWithdrawUsdt) : minWithdrawUsdt))
const withdrawableUsdt = computed(() => wallet.withdrawableBalance)
const withdrawableDisplay = computed(() => usdtToDisplay(wallet.withdrawableBalance))

const withdrawPayoutUsdt = computed(() => {
  if (!isFiat.value) return ''
  const val = Number(amount.value)
  if (!val || val <= 0) return ''
  return displayToUsdt(val).toFixed(2)
})

function formatUsdtAmount(n, digits = 2) {
  return formatUsdt(n, digits)
}

function formatChainUsdt(n, digits = 2) {
  return `${Number(n || 0).toFixed(digits)} USDT`
}

const cnyPayPreview = computed(() => {
  if (preferCnyPay.value || payCurrencyType.value === 'cny') {
    return Number(amount.value || 0).toFixed(2)
  }
  const val = displayToUsdt(Number(amount.value))
  const rate = depositCfg.value?.cny?.cnyPerUsdt || fx.usdtRate || 7.2
  if (!val || val <= 0) return '0.00'
  return (val * rate).toFixed(2)
})

const activeQrImage = computed(() => {
  const qr = depositOrder.value?.qrImages?.[cnyQrChannel.value]
    || depositCfg.value?.cny?.qrcode?.[cnyQrChannel.value]
  return qr?.url || ''
})

const merchantReady = computed(() => {
  const m = depositCfg.value?.cny?.merchant
  return m?.ready === true
})

const wechatReady = computed(() => depositCfg.value?.cny?.qrcode?.wechat?.ready === true)
const alipayReady = computed(() => depositCfg.value?.cny?.qrcode?.alipay?.ready === true)
const qrReady = computed(() => wechatReady.value || alipayReady.value)

const merchantLabel = computed(() => {
  const provider = depositCfg.value?.cny?.merchant?.provider
  return provider ? `${provider}` : null
})

const merchantMethods = computed(() => {
  const methods = depositCfg.value?.cny?.merchant?.methods
  return Array.isArray(methods) ? methods.filter((item) => item?.code) : []
})

const merchantMethodCode = ref('')

const payRates = computed(() => depositCfg.value?.cny?.payRates || {
  USD: 1,
  CNY: Number(depositCfg.value?.cny?.cnyPerUsdt) || 7.2,
  HKD: 7.85,
  BRL: 5.5,
})

const activeMerchantMethod = computed(() => (
  merchantMethods.value.find((item) => item.code === merchantMethodCode.value)
  || merchantMethods.value[0]
  || null
))

onMounted(async () => {
  if (route.query.tab === 'deposit') {
    router.replace('/deposit')
    return
  }
  tab.value = resolveWalletTab(route.query.tab)
  await fx.fetchLines().catch(() => {})
  try {
    const payRes = await api.getPaymentInfo()
    paymentConfig.value = payRes.data
    const cfg = payRes.data?.deposit
    if (preferCnyPay.value && cfg?.cny?.enabled !== false) {
      payCurrencyType.value = 'cny'
    } else if (cfg?.cny?.enabled && !cfg?.usdt?.enabled) {
      payCurrencyType.value = 'cny'
    } else if (!preferCnyPay.value) {
      payCurrencyType.value = 'usdt'
    }
    if (cfg?.cny?.mode === 'merchant' && merchantReady.value) cnySubMode.value = 'merchant'
    else if (qrReady.value) cnySubMode.value = 'qrcode'
    else if (merchantReady.value) cnySubMode.value = 'merchant'
    if (!wechatReady.value && alipayReady.value) cnyQrChannel.value = 'alipay'
    if (!merchantMethodCode.value && merchantMethods.value[0]?.code) {
      merchantMethodCode.value = merchantMethods.value[0].code
    }
  } catch { /* ignore */ }
  await Promise.all([wallet.fetchBalance(), wallet.fetchHistory(), wallet.fetchRechargeOptions()])
  if (auth.user?.usdtAddress) usdtAddress.value = auth.user.usdtAddress
  const defaultOpt = wallet.rechargeOptions.find((o) => o.money === 30) || wallet.rechargeOptions[0]
  if (defaultOpt) selectOption(defaultOpt)
})

onUnmounted(() => {
  if (pollTimer) clearInterval(pollTimer)
})

watch(() => route.query.tab, (v) => {
  if (v === 'deposit') {
    router.replace('/deposit')
    return
  }
  tab.value = resolveWalletTab(v)
})

watch(payCurrencyType, (type) => {
  if (type !== 'cny') return
  if (depositCfg.value?.cny?.mode === 'merchant' && merchantReady.value) cnySubMode.value = 'merchant'
  else if (qrReady.value) cnySubMode.value = 'qrcode'
  else if (merchantReady.value) cnySubMode.value = 'merchant'
})

watch(preferCnyPay, (v) => {
  if (v) payCurrencyType.value = 'cny'
}, { immediate: true })

watch([amountShowsFiat, amountRate], () => {
  if (selectedOption.value) selectOption(selectedOption.value)
})

watch(payCurrencyType, () => {
  if (selectedOption.value) selectOption(selectedOption.value)
})

watch([cnySubMode, merchantMethodCode], () => {
  if (selectedOption.value) selectOption(selectedOption.value)
})

function selectOption(opt) {
  selectedOption.value = opt
  amount.value = String(toAmountDisplay(opt.money))
}

function showWalletMsg(text, tone = 'ok') {
  message.value = text
  messageTone.value = tone
}

function creditedText(data) {
  const usdt = Number(data?.amountBrl || 0) + Number(data?.giftBrl || 0)
  if (!usdt) return ''
  return t('depositPage.credited', {
    amount: usdtToDisplay(usdt).toFixed(2),
    unit: unit.value,
  })
}

function startDepositPolling(orderId) {
  if (pollTimer) clearInterval(pollTimer)
  pollTimer = setInterval(async () => {
    try {
      const res = await api.getDepositStatus(orderId)
      depositOrder.value = { ...depositOrder.value, ...res.data }
      if (res.data.status === 'completed') {
        clearInterval(pollTimer)
        await wallet.fetchBalance()
        await auth.fetchProfile()
        showWalletMsg(t('wallet.orderCompleted'), 'ok')
        showDepositSuccess(creditedText(res.data))
      } else if (res.data.status === 'expired' || res.data.status === 'rejected' || res.data.status === 'failed') {
        clearInterval(pollTimer)
        const failText = res.data.status === 'expired' ? t('depositPage.resultExpired') : t('depositPage.resultRejected')
        showWalletMsg(failText, 'err')
        showDepositFail(failText)
      }
    } catch { /* ignore */ }
  }, 3000)
}

// start withdraw polling
function startWithdrawPolling(orderId) {
  if (pollTimer) clearInterval(pollTimer)
  pollTimer = setInterval(async () => {
    try {
      const res = await api.getWithdrawStatus(orderId)
      withdrawOrder.value = { ...withdrawOrder.value, ...res.data }
      if (res.data.status === 'completed') {
        clearInterval(pollTimer)
        await wallet.fetchHistory()
        message.value = t('wallet.withdrawCompleted')
      } else if (res.data.status === 'failed') {
        clearInterval(pollTimer)
        await wallet.fetchBalance()
        await auth.fetchProfile()
        message.value = t('wallet.withdrawFailed')
      }
    } catch { /* ignore */ }
  }, 5000)
}

async function handleDeposit() {
  const val = Number(amount.value)
  if (!val || val < minDeposit.value) {
    showWalletMsg(`最低充值 ${minDeposit.value} ${unit.value}`, 'err')
    return
  }
  if (payCurrencyType.value === 'cny' && cnySubMode.value === 'merchant' && !merchantReady.value) {
    showWalletMsg(t('wallet.cnyMerchantPending'), 'err')
    return
  }
  if (payCurrencyType.value === 'cny' && cnySubMode.value === 'merchant' && needsPayerBind(auth.user)) {
    pendingMerchant.value = true
    bindOpen.value = true
    return
  }
  loading.value = true
  showWalletMsg('')
  depositOrder.value = null
  try {
    const usdtVal = amountShowsFiat.value ? inputToUsdt(val) : val
    const gift = claimGift.value && selectedOption.value ? selectedOption.value.gift : 0
    const payMethod = payCurrencyType.value === 'cny'
      ? (cnySubMode.value === 'merchant' ? 'cny_merchant' : 'cny')
      : 'usdt'
    const res = await wallet.deposit(usdtVal, gift, {
      payMethod,
      cnyChannel: cnyQrChannel.value,
      methodCode: cnySubMode.value === 'merchant' ? merchantMethodCode.value : '',
    })
    depositOrder.value = res.data
    if (res.data.orderId) rememberDepositOrder(res.data.orderId)
    if (res.data.paymentUrl) {
      window.location.assign(res.data.paymentUrl)
      return
    }
    if (!res.data.manualReview && payMethod === 'cny_merchant') {
      showWalletMsg(t('depositPage.noPayUrl'), 'err')
      showDepositFail(t('depositPage.noPayUrl'))
      return
    }
    showWalletMsg(res.data.manualReview ? t('wallet.cnyManualPending') : t('wallet.orderPending'), 'ok')
    startDepositPolling(res.data.orderId)
  } catch (e) {
    if (isPayerBindError(e.message)) {
      pendingMerchant.value = true
      bindOpen.value = true
      return
    }
    showWalletMsg(e.message, 'err')
    showDepositFail(e.message || t('depositPage.resultFail'))
  } finally {
    loading.value = false
  }
}

async function onPayerSaved() {
  bindOpen.value = false
  if (!pendingMerchant.value) return
  pendingMerchant.value = false
  await handleDeposit()
}

function isValidTronAddress(addr) {
  return /^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(addr.trim())
}

async function handleWithdraw() {
  const displayVal = Number(amount.value)
  const usdtVal = isFiat.value ? displayToUsdt(displayVal) : displayVal
  if (!usdtVal || usdtVal < minWithdrawUsdt) {
    message.value = t('wallet.minWithdraw')
    return
  }
  if (usdtVal > wallet.withdrawableBalance + 0.001) {
    message.value = `可提现余额 ${formatUsdt(withdrawableUsdt.value)}（赠金不可提）`
    return
  }
  const addr = usdtAddress.value.trim()
  if (!addr) {
    message.value = t('wallet.usdtAddressRequired')
    return
  }
  if (!isValidTronAddress(addr)) {
    message.value = t('wallet.usdtAddressInvalid')
    return
  }
  loading.value = true
  message.value = ''
  withdrawOrder.value = null
  try {
    const res = await wallet.withdraw(usdtVal, addr)
    withdrawOrder.value = res.data
    amount.value = ''
    await Promise.all([wallet.fetchBalance(), wallet.fetchHistory(), auth.fetchProfile()])
    message.value = t('wallet.withdrawPending')
    startWithdrawPolling(res.data.orderId)
  } catch (e) {
    message.value = e.message
  } finally {
    loading.value = false
  }
}

async function copyText(text) {
  const ok = await copyToClipboard(text)
  if (!ok) return
  message.value = t('common.copied')
}

function statusLabel(status) {
  return { pending: t('wallet.pending'), completed: t('wallet.completed'), failed: t('wallet.failed') }[status] || status
}

function txTypeLabel(tx) {
  const map = {
    deposit: t('wallet.deposit'),
    withdraw: t('wallet.withdraw'),
    admin_adjust: t('wallet.adminAdjust'),
    deposit_gift: t('wallet.depositGift'),
    withdraw_refund: t('wallet.withdrawRefund'),
  }
  return map[tx.type] || tx.type || t('wallet.history')
}

function txSign(tx) {
  if (tx.type === 'deposit' || tx.type === 'deposit_gift' || tx.type === 'withdraw_refund') return 1
  if (tx.type === 'withdraw') return -1
  if (tx.type === 'admin_adjust') {
    const net = Number(tx.netBrl)
    if (Number.isFinite(net) && net !== 0) return net > 0 ? 1 : -1
  }
  return Number(tx.amount) >= 0 ? 1 : -1
}

function txAmountLabel(tx) {
  const raw = Math.abs(Number(tx.netBrl != null && tx.type === 'admin_adjust' ? tx.netBrl : tx.amount) || 0)
  if (tx.type === 'withdraw') {
    if (tx.payAmount) return formatChainUsdt(tx.payAmount, 6)
    return formatUsdtAmount(raw)
  }
  return formatUsdt(raw)
}
</script>

<template>
  <div class="wallet-hub">
    <PageNavbar :title="t('wallet.title')" />

    <div class="wallet-hub__inner">
    <section class="wallet-hub__hero">
      <div class="wallet-hub__hero-icon" aria-hidden="true">💰</div>
      <p class="wallet-hub__hero-label">{{ t('wallet.gameBalance') }}</p>
      <p class="wallet-hub__hero-amount">
        {{ gameWalletDisplay.toFixed(2) }}
        <small>{{ unit }}</small>
      </p>
    </section>

    <nav class="wallet-hub__tabs">
      <button
        v-for="item in walletTabs"
        :key="item.id"
        type="button"
        class="wallet-hub__tab"
        :class="{ 'wallet-hub__tab--active': tab === item.id }"
        @click="tab = item.id"
      >
        <span v-if="item.glyph" class="wallet-hub__tab-glyph">{{ item.glyph }}</span>
        <i v-else class="iconfont wallet-hub__tab-icon" :class="item.iconClass" />
        <span>{{ t(item.labelKey) }}</span>
      </button>
    </nav>

    <section v-if="tab === 'deposit'" class="wallet-hub__panel">
      <header class="wallet-hub__panel-head">
        <h3>{{ t('wallet.deposit') }}</h3>
        <p>{{ depositHint }}</p>
      </header>

      <div v-if="depositCfg && !preferCnyPay" class="wallet-hub__block">
        <p class="wallet-hub__label">{{ t('wallet.payMethod') }}</p>
        <div class="wallet-hub__chips">
          <button
            v-if="depositCfg.usdt?.enabled !== false"
            type="button"
            class="wallet-hub__chip"
            :class="{ 'wallet-hub__chip--active': payCurrencyType === 'usdt' }"
            @click="payCurrencyType = 'usdt'"
          >
            {{ t('wallet.payUsdt') }}
          </button>
          <button
            v-if="depositCfg.cny?.enabled !== false"
            type="button"
            class="wallet-hub__chip"
            :class="{ 'wallet-hub__chip--active': payCurrencyType === 'cny' }"
            @click="payCurrencyType = 'cny'"
          >
            {{ t('wallet.payCny') }}
          </button>
        </div>
      </div>

      <div v-else-if="depositCfg && preferCnyPay" class="wallet-hub__notice wallet-hub__notice--info">
        当前站点默认 {{ unit }} 线路，请使用人民币扫码/商户通道充值，到账按 {{ unit }} 显示。
      </div>

      <div v-if="payCurrencyType === 'cny'" class="wallet-hub__block">
        <p class="wallet-hub__label">{{ t('wallet.cnyMode') }}</p>
        <div class="wallet-hub__chips">
          <button
            v-if="qrReady"
            type="button"
            class="wallet-hub__chip wallet-hub__chip--sm"
            :class="{ 'wallet-hub__chip--active': cnySubMode === 'qrcode' }"
            @click="cnySubMode = 'qrcode'"
          >
            {{ t('wallet.cnyQrcode') }}
          </button>
          <button
            v-if="merchantReady"
            type="button"
            class="wallet-hub__chip wallet-hub__chip--sm"
            :class="{ 'wallet-hub__chip--active': cnySubMode === 'merchant' }"
            @click="cnySubMode = 'merchant'"
          >
            {{ merchantLabel || t('wallet.cnyMerchant') }}
          </button>
        </div>
        <p v-if="cnySubMode === 'merchant' && merchantReady" class="wallet-hub__notice wallet-hub__notice--info">
          {{ depositCfg?.cny?.merchant?.note }}
        </p>
        <div v-if="cnySubMode === 'merchant' && merchantMethods.length" class="wallet-hub__chips wallet-hub__chips--sub">
          <button
            v-for="item in merchantMethods"
            :key="item.code"
            type="button"
            class="wallet-hub__chip"
            :class="{ 'wallet-hub__chip--active': merchantMethodCode === item.code }"
            @click="merchantMethodCode = item.code"
          >
            {{ item.label || item.code }}
            <small v-if="item.currency"> {{ item.currency }}</small>
          </button>
        </div>
        <p v-if="cnySubMode === 'merchant' && amountUnit" class="wallet-hub__notice wallet-hub__notice--info">
          {{ t('depositPage.collectCurrency', { unit: amountUnit }) }}
        </p>
        <div v-if="cnySubMode === 'qrcode'" class="wallet-hub__chips wallet-hub__chips--sub">
          <button
            v-if="wechatReady"
            type="button"
            class="wallet-hub__chip wallet-hub__chip--wechat"
            :class="{ 'wallet-hub__chip--active': cnyQrChannel === 'wechat' }"
            @click="cnyQrChannel = 'wechat'"
          >
            {{ t('wallet.cnyWechat') }}
          </button>
          <button
            v-if="alipayReady"
            type="button"
            class="wallet-hub__chip wallet-hub__chip--alipay"
            :class="{ 'wallet-hub__chip--active': cnyQrChannel === 'alipay' }"
            @click="cnyQrChannel = 'alipay'"
          >
            {{ t('wallet.cnyAlipay') }}
          </button>
        </div>
      </div>

      <div class="wallet-hub__block">
        <p class="wallet-hub__label">{{ amountLabel }}</p>
        <div class="wallet-hub__amount-grid">
          <button
            v-for="opt in wallet.rechargeOptions"
            :key="opt.id"
            type="button"
            class="wallet-hub__amount"
            :class="{ 'wallet-hub__amount--active': selectedOption?.id === opt.id }"
            @click="selectOption(opt)"
          >
            <span class="wallet-hub__amount-main">{{ toAmountDisplay(opt.money).toFixed(2) }}</span>
            <span class="wallet-hub__amount-unit">{{ amountUnit }}</span>
            <small v-if="opt.gift">+{{ toAmountDisplay(opt.gift).toFixed(2) }}</small>
          </button>
        </div>
      </div>

      <label class="wallet-hub__check">
        <input v-model="claimGift" type="checkbox" />
        <span>{{ t('wallet.claimBonus') }}</span>
      </label>

      <label class="wallet-hub__field">
        <span>{{ amountLabel }}</span>
        <input v-model="amount" class="wallet-hub__input" type="number" :min="minDeposit" />
      </label>

      <p v-if="(preferCnyPay || payCurrencyType === 'cny') && cnySubMode === 'qrcode'" class="wallet-hub__preview">
        {{ t('wallet.cnyPayAmount') }}: <strong>{{ cnyPayPreview }} CNY</strong>
      </p>
      <p v-else-if="(preferCnyPay || payCurrencyType === 'cny') && cnySubMode === 'merchant' && merchantReady" class="wallet-hub__preview">
        {{ t('wallet.cnyPayAmount') }}: <strong>{{ Number(amount || 0).toFixed(2) }} {{ amountUnit }}</strong>
      </p>

      <button
        type="button"
        class="wallet-hub__submit"
        :disabled="loading || depositOrder?.status === 'pending'"
        @click="handleDeposit"
      >
        {{ loading ? t('common.loading') : t('wallet.submitDeposit') }}
      </button>

      <div v-if="depositOrder && depositOrder.payMethod !== 'cny_qrcode' && depositOrder.payMethod !== 'cny_merchant' && depositOrder.payCurrency === 'USDT'" class="wallet-hub__order">
        <h4 class="wallet-hub__order-title">{{ t('wallet.usdtNetwork') }}</h4>
        <div class="wallet-hub__order-row">
          <span>{{ t('wallet.usdtNetwork') }}</span>
          <strong>{{ depositOrder.payNetwork }} ({{ depositOrder.payCurrency }})</strong>
        </div>
        <div class="wallet-hub__order-row">
          <span>{{ t('wallet.usdtAmount') }}</span>
          <strong class="wallet-hub__gold">{{ formatChainUsdt(depositOrder.payAmount) }}</strong>
        </div>
        <div class="wallet-hub__order-row">
          <span>{{ t('wallet.brlCredit') }}</span>
          <strong>{{ formatUsdt(depositOrder.amountBrl + (depositOrder.giftBrl || 0)) }}</strong>
        </div>
        <div class="wallet-hub__address">
          <span>{{ t('wallet.usdtAddress') }}</span>
          <code>{{ depositOrder.payAddress }}</code>
          <button type="button" class="wallet-hub__copy-btn" @click="copyText(depositOrder.payAddress)">
            {{ t('wallet.copyAddress') }}
          </button>
        </div>
        <p class="wallet-hub__muted">{{ t('wallet.expiresIn', { min: 30 }) }}</p>
        <p v-if="depositOrder.status === 'pending'" class="wallet-hub__status wallet-hub__status--pending">{{ t('wallet.orderPending') }}</p>
        <p v-else-if="depositOrder.status === 'completed'" class="wallet-hub__status wallet-hub__status--ok">{{ t('wallet.orderCompleted') }}</p>
      </div>

      <div v-else-if="depositOrder && (depositOrder.payMethod === 'cny_qrcode' || depositOrder.payCurrency === 'CNY') && depositOrder.payMethod !== 'cny_merchant'" class="wallet-hub__order">
        <div class="wallet-hub__order-row">
          <span>{{ t('wallet.cnyPayAmount') }}</span>
          <strong class="wallet-hub__gold">{{ depositOrder.payAmount }} CNY</strong>
        </div>
        <div class="wallet-hub__order-row">
          <span>{{ t('wallet.cnyCredit') }}</span>
          <strong>{{ formatUsdt(depositOrder.amountBrl + (depositOrder.giftBrl || 0)) }}</strong>
        </div>
        <div class="wallet-hub__order-row">
          <span>{{ t('wallet.cnyOrderRef') }}</span>
          <strong>ORDER-{{ depositOrder.orderId }}</strong>
        </div>
        <div v-if="activeQrImage" class="wallet-hub__qr">
          <img :src="activeQrImage" :alt="cnyQrChannel" />
        </div>
        <p class="wallet-hub__muted">{{ t('wallet.cnyQrHint') }}</p>
        <p v-if="depositOrder.status === 'pending'" class="wallet-hub__status wallet-hub__status--pending">{{ t('wallet.cnyManualPending') }}</p>
        <p v-else-if="depositOrder.status === 'completed'" class="wallet-hub__status wallet-hub__status--ok">{{ t('wallet.orderCompleted') }}</p>
      </div>

      <div v-else-if="depositOrder && depositOrder.payMethod === 'cny_merchant'" class="wallet-hub__order">
        <p class="wallet-hub__notice">{{ depositCfg?.cny?.merchant?.note || t('wallet.cnyMerchantPending') }}</p>
        <p v-if="depositOrder.paymentUrl" class="wallet-hub__merchant-link">
          <a :href="depositOrder.paymentUrl" target="_blank" rel="noopener">前往支付</a>
        </p>
      </div>
    </section>

    <section v-if="tab === 'withdraw'" class="wallet-hub__panel">
      <header class="wallet-hub__panel-head">
        <h3>{{ t('wallet.withdraw') }}</h3>
        <p>{{ t('wallet.withdrawHint') }}</p>
        <p v-if="wallet.giftBalance > 0.001" class="wallet-hub__hint">
          可提现 {{ formatUsdt(withdrawableUsdt) }}（赠金不可提）
        </p>
      </header>

      <label class="wallet-hub__field">
        <span>提现金额 ({{ unit }})</span>
        <input v-model="amount" class="wallet-hub__input" type="number" :min="minWithdrawDisplay" step="0.01" />
        <small v-if="withdrawPayoutUsdt" class="wallet-hub__field-hint">
          链上将转账 {{ withdrawPayoutUsdt }} USDT
        </small>
      </label>
      <label class="wallet-hub__field">
        <span>{{ t('wallet.usdtReceiveAddress') }}</span>
        <input v-model="usdtAddress" class="wallet-hub__input" :placeholder="t('wallet.usdtAddressPlaceholder')" />
      </label>
      <button type="button" class="wallet-hub__submit" :disabled="loading" @click="handleWithdraw">
        {{ loading ? t('common.loading') : t('wallet.submitWithdraw') }}
      </button>

      <div v-if="withdrawOrder" class="wallet-hub__order">
        <div class="wallet-hub__order-row">
          <span>{{ t('wallet.usdtNetwork') }}</span>
          <strong>{{ withdrawOrder.payNetwork }} ({{ withdrawOrder.payCurrency }})</strong>
        </div>
        <div class="wallet-hub__order-row">
          <span>{{ t('wallet.withdrawAmountBrl') }}</span>
          <strong>{{ formatUsdtAmount(withdrawOrder.amountBrl) }}</strong>
        </div>
        <div class="wallet-hub__order-row">
          <span>{{ t('wallet.withdrawFee') }}</span>
          <strong>{{ formatUsdtAmount(withdrawOrder.feeBrl) }}</strong>
        </div>
        <div class="wallet-hub__order-row">
          <span>{{ t('wallet.usdtPayoutAmount') }}</span>
          <strong class="wallet-hub__gold">{{ formatChainUsdt(withdrawOrder.payAmount, 6) }}</strong>
        </div>
        <div class="wallet-hub__address">
          <span>{{ t('wallet.usdtReceiveAddress') }}</span>
          <code>{{ withdrawOrder.toAddress }}</code>
          <button type="button" class="wallet-hub__copy-btn" @click="copyText(withdrawOrder.toAddress)">
            {{ t('wallet.copyAddress') }}
          </button>
        </div>
        <p class="wallet-hub__muted">{{ t('wallet.withdrawPreciseNote') }}</p>
        <p v-if="withdrawOrder.status === 'pending'" class="wallet-hub__status wallet-hub__status--pending">{{ t('wallet.withdrawPending') }}</p>
        <p v-else-if="withdrawOrder.status === 'completed'" class="wallet-hub__status wallet-hub__status--ok">{{ t('wallet.withdrawCompleted') }}</p>
        <p v-else-if="withdrawOrder.status === 'failed'" class="wallet-hub__status wallet-hub__status--fail">{{ t('wallet.withdrawFailed') }}</p>
      </div>
    </section>

    <section v-if="tab === 'history'" class="wallet-hub__history">
      <div v-for="tx in wallet.history" :key="tx.id" class="wallet-hub__tx">
        <div class="wallet-hub__tx-main">
          <span class="wallet-hub__tx-type">{{ txTypeLabel(tx) }}</span>
          <small>{{ tx.createdAt }}</small>
          <small v-if="tx.toAddress" class="wallet-hub__tx-addr">{{ tx.toAddress }}</small>
        </div>
        <div class="wallet-hub__tx-side">
          <span :class="txSign(tx) >= 0 ? 'wallet-hub__tx-in' : 'wallet-hub__tx-out'">
            {{ txSign(tx) >= 0 ? '+' : '-' }}{{ txAmountLabel(tx) }}
          </span>
          <small>{{ statusLabel(tx.status) }}</small>
        </div>
      </div>
      <EmptyState v-if="!wallet.history.length" :text="t('common.noData')" />
    </section>

    <p v-if="message" class="toast" :class="{ 'toast--err': messageTone === 'err' }">{{ message }}</p>
    </div>
    <PayerBindModal :open="bindOpen" @close="bindOpen = false" @saved="onPayerSaved" />
  </div>
</template>

<style scoped lang="scss">
.wallet-hub {
  min-height: 100%;
  padding-bottom: calc(var(--bottom-nav-h) + 20px);
  background: var(--bg-secondary);

  &__inner {
    padding: 0 14px;
  }

  &__hero {
    margin: 12px 0 14px;
    padding: 20px 16px;
    border-radius: 16px;
    text-align: center;
    background: linear-gradient(145deg, var(--accent-soft-bg-3) 0%, #fff 45%, #fff 100%);
    border: 1px solid rgba(212, 168, 75, 0.25);
    box-shadow: 0 4px 18px rgba(212, 168, 75, 0.12);
  }

  &__hero-icon {
    width: 48px;
    height: 48px;
    margin: 0 auto 10px;
    border-radius: 50%;
    background: linear-gradient(180deg, var(--accent-soft-bg-3), var(--accent-soft-bg-2));
    border: 1px solid #d4c4f5;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 22px;
  }

  &__hero-label {
    font-size: 12px;
    color: var(--text-muted);
    margin-bottom: 6px;
  }

  &__hero-amount {
    font-size: 32px;
    font-weight: 800;
    color: var(--text-primary);
    line-height: 1.1;

    small {
      font-size: 14px;
      font-weight: 600;
      color: var(--accent-muted);
      margin-left: 4px;
    }
  }

  &__hero-sub {
    margin-top: 8px;
    font-size: 12px;
    color: var(--text-muted);
  }

  &__tabs {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 8px;
    margin-bottom: 12px;
  }

  &__tab {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    padding: 12px 6px;
    border-radius: 12px;
    border: 1px solid var(--border);
    background: var(--bg-card);
    font-size: 11px;
    font-weight: 600;
    color: var(--text-secondary);
    box-shadow: 0 1px 4px rgba(0, 0, 0, 0.04);
    transition: border-color 0.2s, background 0.2s, color 0.2s;

    &--active {
      border-color: var(--accent-hover);
      background: linear-gradient(180deg, rgba(255, 248, 232, 0.95), rgba(245, 230, 200, 0.5));
      color: #9a7209;
    }
  }

  &__tab-glyph {
    width: 36px;
    height: 36px;
    border-radius: 10px;
    background: linear-gradient(180deg, var(--accent-soft-bg-3), var(--accent-soft-bg-2));
    border: 1px solid #d4c4f5;
    color: var(--accent-muted);
    font-size: 16px;
    font-weight: 700;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  &__tab-icon {
    width: 36px;
    height: 36px;
    border-radius: 10px;
    background: linear-gradient(180deg, #eef6ff, #dbeafe);
    border: 1px solid #bfdbfe;
    color: #2563eb;
    font-size: 18px;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  &__panel {
    background: var(--bg-card);
    border-radius: 16px;
    padding: 16px;
    border: 1px solid var(--border);
    box-shadow: 0 2px 12px rgba(0, 0, 0, 0.04);
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  &__panel-head {
    padding-bottom: 12px;
    border-bottom: 1px solid var(--border);
    background: linear-gradient(90deg, rgba(212, 168, 75, 0.1), transparent 70%);
    margin: -16px -16px 0;
    padding: 16px;
    border-radius: 16px 16px 0 0;

    h3 {
      font-size: 16px;
      font-weight: 700;
      color: var(--text-primary);
      margin-bottom: 4px;
    }

    p {
      font-size: 12px;
      color: var(--text-muted);
      line-height: 1.45;
    }
  }

  &__block {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  &__label {
    font-size: 12px;
    font-weight: 600;
    color: var(--text-secondary);
  }

  &__chips {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;

    &--sub {
      margin-top: 4px;
    }
  }

  &__chip {
    flex: 1;
    min-width: 100px;
    padding: 10px 12px;
    border-radius: 10px;
    border: 1px solid var(--border);
    background: var(--bg-secondary);
    font-size: 13px;
    font-weight: 600;
    color: var(--text-secondary);
    transition: all 0.2s;

    small {
      font-weight: 700;
      color: #15803d;
    }

    &--sm {
      min-width: 120px;
      font-size: 12px;
    }

    &--active {
      border-color: var(--accent-hover);
      background: rgba(212, 168, 75, 0.12);
      color: #9a7209;
    }

    &--wechat.wallet-hub__chip--active {
      border-color: #22c55e;
      background: rgba(34, 197, 94, 0.1);
      color: #15803d;
    }

    &--alipay.wallet-hub__chip--active {
      border-color: #3b82f6;
      background: rgba(59, 130, 246, 0.1);
      color: #1d4ed8;
    }

    &--disabled,
    &:disabled {
      opacity: 0.45;
      cursor: not-allowed;
    }
  }

  &__amount-grid {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 8px;
  }

  &__amount {
    padding: 12px 8px;
    border-radius: 12px;
    border: 1px solid var(--border);
    background: var(--bg-secondary);
    text-align: center;
    transition: all 0.2s;

    &--active {
      border-color: var(--accent-hover);
      background: rgba(212, 168, 75, 0.12);
      box-shadow: 0 0 0 1px rgba(212, 168, 75, 0.2);
    }
  }

  &__amount-main {
    display: block;
    font-size: 18px;
    font-weight: 800;
    color: var(--text-primary);
    line-height: 1.1;
  }

  &__amount-unit {
    display: block;
    font-size: 10px;
    color: var(--text-muted);
    margin-top: 2px;
  }

  &__amount small {
    display: block;
    margin-top: 4px;
    font-size: 11px;
    color: var(--accent-muted);
    font-weight: 600;
  }

  &__check {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 13px;
    color: var(--text-secondary);
    cursor: pointer;

    input {
      width: 16px;
      height: 16px;
      accent-color: var(--accent-hover);
    }
  }

  &__field {
    display: flex;
    flex-direction: column;
    gap: 6px;
    font-size: 12px;
    font-weight: 600;
    color: var(--text-secondary);
  }

  &__field-hint {
    font-size: 11px;
    font-weight: 500;
    color: var(--text-muted);
    line-height: 1.4;
  }

  &__input {
    width: 100%;
    padding: 12px 14px;
    border-radius: 10px;
    border: 1px solid var(--border);
    background: var(--bg-secondary);
    color: var(--text-primary);
    font-size: 16px;
    font-weight: 600;

    &::placeholder {
      color: var(--text-muted);
      font-weight: 400;
    }

    &:focus {
      outline: none;
      border-color: var(--accent-hover);
      box-shadow: 0 0 0 2px rgba(212, 168, 75, 0.15);
    }
  }

  &__preview {
    font-size: 13px;
    color: var(--text-secondary);

    strong {
      color: var(--accent-muted);
    }
  }

  &__notice {
    font-size: 12px;
    line-height: 1.45;
    padding: 10px 12px;
    border-radius: 10px;
    background: rgba(212, 168, 75, 0.1);
    border: 1px dashed rgba(212, 168, 75, 0.45);
    color: #9a7209;

    &--info {
      background: rgba(22, 119, 255, 0.08);
      border: 1px solid rgba(22, 119, 255, 0.22);
      color: #1d5fbf;
    }
  }

  &__submit {
    width: 100%;
    padding: 14px 20px;
    border-radius: 12px;
    border: none;
    font-size: 15px;
    font-weight: 700;
    color: #fff;
    background: var(--accent-gradient-vertical-deep);
    box-shadow: 0 4px 14px rgba(212, 168, 75, 0.35);
    transition: filter 0.2s, transform 0.2s;

    &:hover:not(:disabled) {
      filter: brightness(1.05);
    }

    &:active:not(:disabled) {
      transform: scale(0.99);
    }

    &:disabled {
      opacity: 0.55;
      cursor: not-allowed;
      box-shadow: none;
    }
  }

  &__order {
    padding: 14px;
    border-radius: 12px;
    background: var(--bg-secondary);
    border: 1px solid var(--border);
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  &__order-title {
    font-size: 14px;
    font-weight: 700;
    color: var(--text-primary);
  }

  &__order-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
    font-size: 13px;

    span {
      color: var(--text-muted);
      flex-shrink: 0;
    }

    strong {
      color: var(--text-primary);
      text-align: right;
    }
  }

  &__gold {
    color: var(--accent-muted) !important;
  }

  &__address {
    display: flex;
    flex-direction: column;
    gap: 8px;

    span {
      font-size: 12px;
      color: var(--text-muted);
    }

    code {
      font-size: 11px;
      word-break: break-all;
      color: #2563eb;
      background: var(--bg-card);
      padding: 10px 12px;
      border-radius: 10px;
      border: 1px solid var(--border);
      line-height: 1.5;
    }
  }

  &__copy-btn {
    align-self: flex-start;
    padding: 8px 14px;
    border-radius: 8px;
    border: 1px solid var(--border);
    background: var(--bg-card);
    font-size: 12px;
    font-weight: 600;
    color: #2563eb;
  }

  &__qr {
    display: flex;
    justify-content: center;
    padding: 8px 0;

    img {
      width: min(100%, 220px);
      border-radius: 12px;
      border: 1px solid var(--border);
      background: #fff;
    }
  }

  &__muted {
    font-size: 11px;
    color: var(--text-muted);
    text-align: center;
    line-height: 1.45;
  }

  &__merchant-link a {
    color: #2563eb;
    font-weight: 600;
    font-size: 14px;
  }

  &__status {
    text-align: center;
    font-size: 13px;
    font-weight: 600;

    &--pending { color: var(--accent-hover); }
    &--ok { color: #22c55e; }
    &--fail { color: var(--danger); }
  }

  &__history {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  &__tx {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 12px;
    padding: 14px;
    border-radius: 12px;
    background: var(--bg-card);
    border: 1px solid var(--border);
    box-shadow: 0 1px 4px rgba(0, 0, 0, 0.03);
  }

  &__tx-main,
  &__tx-side {
    display: flex;
    flex-direction: column;
    gap: 4px;
    font-size: 13px;
  }

  &__tx-main {
    max-width: 58%;
  }

  &__tx-type {
    font-weight: 600;
    color: var(--text-primary);
  }

  &__tx-main small,
  &__tx-side small {
    font-size: 11px;
    color: var(--text-muted);
  }

  &__tx-addr {
    word-break: break-all;
    font-size: 10px !important;
  }

  &__tx-in {
    font-weight: 700;
    color: #22c55e;
    text-align: right;
  }

  &__tx-out {
    font-weight: 700;
    color: var(--accent-muted);
    text-align: right;
  }
}
</style>
