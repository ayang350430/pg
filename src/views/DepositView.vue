<script setup>
import { ref, computed, onMounted, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useAuthStore, useWalletStore } from '@/stores'
import { useDisplayCurrency } from '@/composables/useDisplayCurrency'
import { openSupportDeposit } from '@/composables/useSupport'
import PageNavbar from '@/components/PageNavbar.vue'
import PayerBindModal from '@/components/PayerBindModal.vue'
import api from '@/api'
import { needsPayerBind, isPayerBindError } from '@/utils/payer'
import { rememberDepositOrder } from '@/utils/depositOrder'
import { useDepositResult } from '@/composables/useDepositResult'

const { t } = useI18n()
const auth = useAuthStore()
const wallet = useWalletStore()
const { unit, preferCnyPay } = useDisplayCurrency()

const amount = ref('')
const selectedOption = ref(null)
const cnyChannel = ref('wechat')
const depositCfg = ref(null)
const loading = ref(false)
const err = ref('')
const bindOpen = ref(false)
const pendingMerchant = ref(false)
const { showDepositFail } = useDepositResult()

const cnyRate = computed(() => Number(depositCfg.value?.cny?.cnyPerUsdt) || 7.2)
const payRates = computed(() => depositCfg.value?.cny?.payRates || { USD: 1, CNY: cnyRate.value, HKD: 7.85, BRL: 5.5 })
const merchantReady = computed(() => depositCfg.value?.cny?.merchant?.ready === true)

const channels = computed(() => {
  const qr = depositCfg.value?.cny?.qrcode || {}
  const list = []
  if (qr.wechat?.ready) {
    list.push({
      key: 'wechat',
      label: qr.wechat.label || t('wallet.cnyWechat'),
      kind: 'qr',
      currency: 'CNY',
      rate: Number(payRates.value.CNY) || cnyRate.value,
    })
  }
  if (qr.alipay?.ready) {
    list.push({
      key: 'alipay',
      label: qr.alipay.label || t('wallet.cnyAlipay'),
      kind: 'qr',
      currency: 'CNY',
      rate: Number(payRates.value.CNY) || cnyRate.value,
    })
  }
  if (merchantReady.value) {
    const m = depositCfg.value.cny.merchant
    const methods = Array.isArray(m.methods) && m.methods.length
      ? m.methods
      : [{ code: '', label: m.provider || t('wallet.cnyMerchant'), currency: 'USD', rate: 1 }]
    methods.forEach((item) => {
      const currency = String(item.currency || 'USD').toUpperCase()
      list.push({
        key: item.code ? `merchant:${item.code}` : 'merchant',
        label: item.label || item.code || m.provider || t('wallet.cnyMerchant'),
        kind: 'merchant',
        methodCode: item.code || '',
        currency,
        rate: Number(item.rate) || Number(payRates.value[currency]) || 1,
      })
    })
  }
  return list
})

const activeChannel = computed(() => channels.value.find((item) => item.key === cnyChannel.value) || channels.value[0] || null)

const payUnit = computed(() => {
  const code = String(activeChannel.value?.currency || '').toUpperCase()
  if (code) return code
  return preferCnyPay.value ? 'CNY' : unit.value
})

const payRate = computed(() => {
  const rate = Number(activeChannel.value?.rate)
  if (rate > 0) return rate
  const code = payUnit.value
  return Number(payRates.value[code]) || (preferCnyPay.value ? cnyRate.value : 1)
})

const minDepositUsdt = computed(() => Number(depositCfg.value?.cny?.minDeposit) || 50)
const minDepositDisplay = computed(() => Math.round(minDepositUsdt.value * payRate.value * 100) / 100)

function toAmountDisplay(usdt) {
  return Math.round((Number(usdt) || 0) * payRate.value * 100) / 100
}

function toUsdt(display) {
  const rate = payRate.value
  if (!rate) return 0
  return Math.round(((Number(display) || 0) / rate) * 1e6) / 1e6
}

function selectOption(opt) {
  selectedOption.value = opt
  amount.value = String(toAmountDisplay(opt.money).toFixed(2))
}

function onCustomAmount() {
  selectedOption.value = null
}

watch(
  () => [activeChannel.value?.key, payRate.value],
  () => {
    if (selectedOption.value) selectOption(selectedOption.value)
  },
)

async function load() {
  err.value = ''
  try {
    const [payRes] = await Promise.all([
      api.getPaymentInfo(),
      wallet.fetchRechargeOptions(),
      wallet.fetchBalance(),
    ])
    depositCfg.value = payRes.data?.deposit || null
    if (channels.value.length && !channels.value.some((item) => item.key === cnyChannel.value)) {
      cnyChannel.value = channels.value[0].key
    }
    const defaultOpt = wallet.rechargeOptions.find((o) => o.money === 50) || wallet.rechargeOptions[0]
    if (defaultOpt) selectOption(defaultOpt)
  } catch (e) {
    err.value = e.message || t('supportWidget.sendFail')
  }
}

async function payMerchant(usdtVal) {
  loading.value = true
  err.value = ''
  try {
    const res = await api.deposit(usdtVal, selectedOption.value?.gift || 0, {
      payMethod: 'cny_merchant',
      methodCode: activeChannel.value?.methodCode || '',
    })
    const orderId = res.data?.orderId
    const payUrl = res.data?.paymentUrl
    if (!payUrl) {
      showDepositFail(t('depositPage.noPayUrl'))
      return
    }
    if (orderId) rememberDepositOrder(orderId)
    window.location.assign(payUrl)
  } catch (e) {
    if (isPayerBindError(e.message)) {
      pendingMerchant.value = true
      bindOpen.value = true
      return
    }
    err.value = e.message || t('supportWidget.sendFail')
    showDepositFail(err.value)
  } finally {
    loading.value = false
  }
}

async function submit() {
  const displayVal = Number(amount.value)
  if (!displayVal || displayVal < minDepositDisplay.value) {
    err.value = t('supportWidget.depositAmountMin', {
      min: minDepositDisplay.value.toFixed(2),
      unit: payUnit.value,
    })
    showDepositFail(err.value)
    return
  }
  const channel = activeChannel.value
  if (!channel) {
    err.value = t('depositPage.noChannel')
    showDepositFail(err.value)
    return
  }
  const usdtVal = toUsdt(displayVal)
  const amountCny = Math.round(usdtVal * (Number(payRates.value.CNY) || cnyRate.value) * 100) / 100
  if (channel.kind === 'merchant') {
    try { await auth.ensureSession({ soft: true }) } catch { /* ignore */ }
    if (needsPayerBind(auth.user)) {
      pendingMerchant.value = true
      bindOpen.value = true
      return
    }
    await payMerchant(usdtVal)
    return
  }
  loading.value = true
  err.value = ''
  try {
    openSupportDeposit({
      amountCny,
      channel: channel.key,
      gift: selectedOption.value?.gift || 0,
    })
  } catch (e) {
    err.value = e.message || t('supportWidget.sendFail')
  } finally {
    loading.value = false
  }
}

async function onPayerSaved() {
  bindOpen.value = false
  if (!pendingMerchant.value) return
  pendingMerchant.value = false
  const displayVal = Number(amount.value)
  const usdtVal = toUsdt(displayVal)
  await payMerchant(usdtVal)
}

onMounted(load)
</script>

<template>
  <div class="deposit-page">
    <PageNavbar :title="t('wallet.deposit')" />

    <div class="deposit-page__body">
      <p class="deposit-page__hint">{{ t('depositPage.hint') }}</p>

      <p v-if="!channels.length" class="deposit-page__err">{{ t('depositPage.noChannel') }}</p>
      <div v-else class="deposit-page__channels">
        <button
          v-for="item in channels"
          :key="item.key"
          type="button"
          class="deposit-page__chip"
          :class="{ 'deposit-page__chip--active': (activeChannel && activeChannel.key) === item.key }"
          @click="cnyChannel = item.key"
        >
          <span>{{ item.label }}</span>
          <small v-if="item.currency">{{ item.currency }}</small>
        </button>
      </div>
      <p v-if="payUnit" class="deposit-page__currency">
        {{ t('depositPage.collectCurrency', { unit: payUnit }) }}
      </p>
      <p v-if="activeChannel?.kind === 'merchant' && depositCfg?.cny?.merchant?.note" class="deposit-page__hint">
        {{ depositCfg.cny.merchant.note }}
      </p>

      <p class="deposit-page__label">{{ t('supportWidget.depositAmountLabel', { unit: payUnit }) }}</p>
      <div class="deposit-page__grid">
        <button
          v-for="opt in wallet.rechargeOptions"
          :key="opt.id"
          type="button"
          class="deposit-page__amount"
          :class="{ 'deposit-page__amount--active': selectedOption?.id === opt.id }"
          @click="selectOption(opt)"
        >
          <span class="deposit-page__amount-main">{{ toAmountDisplay(opt.money).toFixed(0) }}</span>
          <span class="deposit-page__amount-unit">{{ payUnit }}</span>
          <small v-if="opt.gift">+{{ toAmountDisplay(opt.gift).toFixed(0) }}</small>
        </button>
      </div>

      <label class="deposit-page__field">
        <span>{{ t('supportWidget.depositAmountLabel', { unit: payUnit }) }}</span>
        <input
          v-model="amount"
          type="number"
          min="1"
          step="1"
          inputmode="decimal"
          :placeholder="t('supportWidget.depositAmountMin', { min: minDepositDisplay.toFixed(2), unit: payUnit })"
          @input="onCustomAmount"
        />
      </label>

      <p v-if="err" class="deposit-page__err">{{ err }}</p>

      <button
        type="button"
        class="deposit-page__submit"
        :disabled="loading || !amount || !channels.length"
        @click="submit"
      >
        {{ loading ? t('common.loading') : t('depositPage.submit') }}
      </button>
    </div>

    <PayerBindModal :open="bindOpen" @close="bindOpen = false" @saved="onPayerSaved" />
  </div>
</template>

<style scoped lang="scss">
.deposit-page {
  min-height: 100%;
  background: var(--bg-primary);
  padding-bottom: 24px;

  &__body {
    padding: 16px;
    max-width: 480px;
    margin: 0 auto;
  }

  &__hint {
    margin: 0 0 16px;
    font-size: 13px;
    line-height: 1.5;
    color: var(--text-muted);
  }

  &__channels {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-bottom: 16px;
  }

  &__chip {
    flex: 1 1 calc(33.33% - 8px);
    min-width: 72px;
    height: auto;
    min-height: 44px;
    padding: 6px 4px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 2px;
    border: 1px solid var(--border);
    border-radius: 10px;
    background: var(--bg-card);
    font-size: 13px;
    font-weight: 600;
    color: var(--text-secondary);

    small {
      font-size: 10px;
      font-weight: 700;
      letter-spacing: 0.04em;
      color: #15803d;
    }

    &--active {
      border-color: #22c55e;
      background: rgba(34, 197, 94, 0.1);
      color: #15803d;
    }
  }

  &__currency {
    margin: 0 0 14px;
    padding: 8px 12px;
    border-radius: 10px;
    background: rgba(34, 197, 94, 0.12);
    color: #15803d;
    font-size: 13px;
    font-weight: 700;
    line-height: 1.4;
  }

  &__label {
    margin: 0 0 8px;
    font-size: 12px;
    font-weight: 600;
    color: var(--text-secondary);
  }

  &__grid {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 8px;
    margin-bottom: 16px;
  }

  &__amount {
    padding: 12px 8px;
    border-radius: 12px;
    border: 1px solid var(--border);
    background: var(--bg-card);
    text-align: center;

    &--active {
      border-color: var(--accent-hover, #d4a84b);
      background: rgba(212, 168, 75, 0.12);
    }
  }

  &__amount-main {
    display: block;
    font-size: 18px;
    font-weight: 800;
    color: var(--text-primary);
  }

  &__amount-unit {
    display: block;
    font-size: 10px;
    color: var(--text-muted);
  }

  small {
    display: block;
    margin-top: 2px;
    font-size: 11px;
    color: #16a34a;
  }

  &__field {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin-bottom: 16px;

    span {
      font-size: 12px;
      color: var(--text-muted);
    }

    input {
      height: 44px;
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 0 12px;
      font-size: 16px;
      background: var(--bg-card);
      color: var(--text-primary);
    }
  }

  &__err {
    margin: 0 0 12px;
    font-size: 13px;
    color: #dc2626;
  }

  &__submit {
    width: 100%;
    height: 46px;
    border: none;
    border-radius: 12px;
    background: var(--accent-gradient-vertical-deep, linear-gradient(180deg, #e0b83a, #c4921a));
    color: #fff;
    font-size: 16px;
    font-weight: 700;
    cursor: pointer;

    &:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }
  }
}
</style>

