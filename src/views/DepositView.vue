<script setup>
import { ref, computed, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { useWalletStore } from '@/stores'
import { useDisplayCurrency } from '@/composables/useDisplayCurrency'
import { openSupportDeposit } from '@/composables/useSupport'
import PageNavbar from '@/components/PageNavbar.vue'
import api from '@/api'

const { t } = useI18n()
const wallet = useWalletStore()
const { unit, usdtToDisplay, displayToUsdt, preferCnyPay } = useDisplayCurrency()

const amount = ref('')
const selectedOption = ref(null)
const cnyChannel = ref('wechat')
const depositCfg = ref(null)
const loading = ref(false)
const err = ref('')

const cnyRate = computed(() => Number(depositCfg.value?.cny?.cnyPerUsdt) || 7.2)
const minDepositUsdt = computed(() => Number(depositCfg.value?.cny?.minDeposit) || 50)
const minDepositDisplay = computed(() => usdtToDisplay(minDepositUsdt.value))
const merchantReady = computed(() => depositCfg.value?.cny?.merchant?.ready === true)

const channels = computed(() => {
  const qr = depositCfg.value?.cny?.qrcode || {}
  const list = []
  if (qr.wechat?.ready) {
    list.push({ key: 'wechat', label: qr.wechat.label || t('wallet.cnyWechat'), kind: 'qr' })
  }
  if (qr.alipay?.ready) {
    list.push({ key: 'alipay', label: qr.alipay.label || t('wallet.cnyAlipay'), kind: 'qr' })
  }
  if (merchantReady.value) {
    const m = depositCfg.value.cny.merchant
    list.push({
      key: 'merchant',
      label: m.provider || t('wallet.cnyMerchant'),
      kind: 'merchant',
    })
  }
  return list
})

const activeChannel = computed(() => channels.value.find((item) => item.key === cnyChannel.value) || channels.value[0] || null)

function toAmountDisplay(usdt) {
  return usdtToDisplay(usdt)
}

function selectOption(opt) {
  selectedOption.value = opt
  amount.value = String(toAmountDisplay(opt.money).toFixed(2))
}

function onCustomAmount() {
  selectedOption.value = null
}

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

async function submit() {
  const displayVal = Number(amount.value)
  if (!displayVal || displayVal < minDepositDisplay.value) {
    err.value = t('supportWidget.depositAmountMin', {
      min: minDepositDisplay.value.toFixed(2),
      unit: unit.value,
    })
    return
  }
  const channel = activeChannel.value
  if (!channel) {
    err.value = t('depositPage.noChannel')
    return
  }
  const usdtVal = preferCnyPay.value ? displayToUsdt(displayVal) : displayVal
  const amountCny = preferCnyPay.value
    ? displayVal
    : Math.round(usdtVal * cnyRate.value * 100) / 100
  loading.value = true
  err.value = ''
  try {
    if (channel.kind === 'merchant') {
      const res = await api.deposit(usdtVal, selectedOption.value?.gift || 0, {
        payMethod: 'cny_merchant',
      })
      const payUrl = res.data?.paymentUrl
      if (payUrl) window.location.assign(payUrl)
      return
    }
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
          {{ item.label }}
        </button>
      </div>
      <p v-if="activeChannel?.kind === 'merchant' && depositCfg?.cny?.merchant?.note" class="deposit-page__hint">
        {{ depositCfg.cny.merchant.note }}
      </p>

      <p class="deposit-page__label">{{ t('supportWidget.depositAmountLabel', { unit: unit }) }}</p>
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
          <span class="deposit-page__amount-unit">{{ unit }}</span>
          <small v-if="opt.gift">+{{ toAmountDisplay(opt.gift).toFixed(0) }}</small>
        </button>
      </div>

      <label class="deposit-page__field">
        <span>{{ t('supportWidget.depositAmountLabel', { unit: unit }) }}</span>
        <input
          v-model="amount"
          type="number"
          min="1"
          step="1"
          inputmode="decimal"
          :placeholder="t('supportWidget.depositAmountMin', { min: minDepositDisplay.toFixed(2), unit: unit })"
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
    gap: 8px;
    margin-bottom: 16px;
  }

  &__chip {
    flex: 1;
    height: 40px;
    border: 1px solid var(--border);
    border-radius: 10px;
    background: var(--bg-card);
    font-size: 13px;
    font-weight: 600;
    color: var(--text-secondary);

    &--active {
      border-color: #22c55e;
      background: rgba(34, 197, 94, 0.1);
      color: #15803d;
    }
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

