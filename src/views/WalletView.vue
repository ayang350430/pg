<script setup>
import { ref, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { useWalletStore, useAuthStore } from '@/stores'
import EmptyState from '@/components/EmptyState.vue'
import { copyToClipboard } from '@/utils/clipboard'

const { t } = useI18n()
const wallet = useWalletStore()
const auth = useAuthStore()

const tab = ref('deposit')
const amount = ref('')
const pixKey = ref('')
const pixType = ref('cpf')
const pixCode = ref('')
const message = ref('')
const loading = ref(false)

onMounted(async () => {
  await Promise.all([wallet.fetchBalance(), wallet.fetchHistory()])
})

async function handleDeposit() {
  const val = Number(amount.value)
  if (!val || val < 10) return
  loading.value = true
  message.value = ''
  try {
    const res = await wallet.deposit(val)
    pixCode.value = res.data.pixCode
    await wallet.fetchBalance()
    auth.user.balance = wallet.balance
    message.value = t('wallet.success')
  } catch (e) {
    message.value = e.message
  } finally {
    loading.value = false
  }
}

async function handleWithdraw() {
  const val = Number(amount.value)
  if (!val || val < 20 || !pixKey.value) return
  loading.value = true
  message.value = ''
  try {
    await wallet.withdraw(val, pixKey.value, pixType.value)
    await Promise.all([wallet.fetchBalance(), wallet.fetchHistory()])
    auth.user.balance = wallet.balance
    amount.value = ''
    pixKey.value = ''
    message.value = t('wallet.success')
  } catch (e) {
    message.value = e.message
  } finally {
    loading.value = false
  }
}

async function copyPix() {
  const ok = await copyToClipboard(pixCode.value)
  if (!ok) return
  message.value = t('common.copied')
}

function statusLabel(status) {
  const map = {
    pending: t('wallet.pending'),
    completed: t('wallet.completed'),
    failed: t('wallet.failed'),
  }
  return map[status] || status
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
</script>

<template>
  <div class="wallet-page">
    <h1 class="page-title">{{ t('wallet.title') }}</h1>

    <div class="wallet-page__balance card">
      <span class="wallet-page__balance-label">{{ t('wallet.balance') }}</span>
      <span class="wallet-page__balance-value">{{ wallet.balance.toFixed(2) }} USDT</span>
    </div>

    <div class="wallet-page__tabs">
      <button
        type="button"
        class="wallet-page__tab"
        :class="{ 'wallet-page__tab--active': tab === 'deposit' }"
        @click="tab = 'deposit'"
      >
        {{ t('wallet.deposit') }}
      </button>
      <button
        type="button"
        class="wallet-page__tab"
        :class="{ 'wallet-page__tab--active': tab === 'withdraw' }"
        @click="tab = 'withdraw'"
      >
        {{ t('wallet.withdraw') }}
      </button>
      <button
        type="button"
        class="wallet-page__tab"
        :class="{ 'wallet-page__tab--active': tab === 'history' }"
        @click="tab = 'history'"
      >
        {{ t('wallet.history') }}
      </button>
    </div>

    <div v-if="tab === 'deposit'" class="wallet-page__form card">
      <p class="text-muted wallet-page__hint">{{ t('wallet.depositHint') }}</p>
      <label>
        <span class="wallet-page__label">{{ t('wallet.amount') }}</span>
        <input v-model="amount" type="number" min="10" step="1" placeholder="100" />
      </label>
      <p class="text-muted" style="font-size:12px">{{ t('wallet.minDeposit') }}</p>
      <button class="btn btn--primary btn--block" type="button" :disabled="loading" @click="handleDeposit">
        {{ t('wallet.submitDeposit') }}
      </button>
      <div v-if="pixCode" class="wallet-page__pix card">
        <p class="wallet-page__pix-label">PIX Copia e Cola</p>
        <code class="wallet-page__pix-code">{{ pixCode }}</code>
        <button class="btn btn--ghost btn--sm" type="button" @click="copyPix">{{ t('common.copy') }}</button>
      </div>
    </div>

    <div v-if="tab === 'withdraw'" class="wallet-page__form card">
      <p class="text-muted wallet-page__hint">{{ t('wallet.withdrawHint') }}</p>
      <label>
        <span class="wallet-page__label">{{ t('wallet.amount') }}</span>
        <input v-model="amount" type="number" min="20" step="1" placeholder="50" />
      </label>
      <label>
        <span class="wallet-page__label">{{ t('wallet.pixType') }}</span>
        <select v-model="pixType">
          <option value="cpf">{{ t('wallet.cpf') }}</option>
          <option value="email">{{ t('wallet.email') }}</option>
          <option value="phone">{{ t('wallet.phone') }}</option>
          <option value="random">{{ t('wallet.random') }}</option>
        </select>
      </label>
      <label>
        <span class="wallet-page__label">{{ t('wallet.pixKey') }}</span>
        <input v-model="pixKey" type="text" />
      </label>
      <p class="text-muted" style="font-size:12px">{{ t('wallet.minWithdraw') }}</p>
      <button class="btn btn--primary btn--block" type="button" :disabled="loading" @click="handleWithdraw">
        {{ t('wallet.submitWithdraw') }}
      </button>
    </div>

    <div v-if="tab === 'history'" class="wallet-page__history">
      <div v-for="tx in wallet.history" :key="tx.id" class="wallet-page__tx card">
        <div class="wallet-page__tx-left">
          <span class="wallet-page__tx-type">
            {{ txSign(tx) >= 0 ? '↓' : '↑' }}
            {{ txTypeLabel(tx) }}
          </span>
          <span class="text-muted" style="font-size:12px">{{ tx.createdAt }}</span>
        </div>
        <div class="wallet-page__tx-right">
          <span :class="txSign(tx) >= 0 ? 'text-accent' : 'text-gold'">
            {{ txSign(tx) >= 0 ? '+' : '-' }}{{ Math.abs(Number(tx.netBrl != null && tx.type === 'admin_adjust' ? tx.netBrl : tx.amount) || 0).toFixed(2) }} USDT
          </span>
          <span class="wallet-page__tx-status" :class="`wallet-page__tx-status--${tx.status}`">
            {{ statusLabel(tx.status) }}
          </span>
        </div>
      </div>
      <EmptyState v-if="!wallet.history.length" :text="t('common.noData')" />
    </div>

    <p v-if="message" class="toast">{{ message }}</p>
  </div>
</template>

<style scoped lang="scss">
.wallet-page {
  min-height: 100%;
  background: #fff;
  &__balance {
    text-align: center;
    margin-bottom: 20px;
    padding: 24px;
  }

  &__balance-label {
    display: block;
    font-size: 13px;
    color: var(--text-secondary);
    margin-bottom: 4px;
  }

  &__balance-value {
    font-size: 32px;
    font-weight: 700;
    color: var(--accent-gold);
  }

  &__tabs {
    display: flex;
    gap: 8px;
    margin-bottom: 16px;
  }

  &__tab {
    flex: 1;
    padding: 10px;
    border-radius: var(--radius-sm);
    border: 1px solid var(--border);
    color: var(--text-secondary);
    font-size: 13px;
    font-weight: 500;

    &--active {
      background: rgba(0, 210, 106, 0.12);
      border-color: var(--accent);
      color: var(--accent);
    }
  }

  &__form {
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  &__hint {
    font-size: 13px;
  }

  &__label {
    display: block;
    font-size: 13px;
    color: var(--text-secondary);
    margin-bottom: 6px;
  }

  &__pix {
    margin-top: 8px;
    background: var(--bg-elevated);
  }

  &__pix-label {
    font-size: 12px;
    color: var(--accent);
    margin-bottom: 8px;
  }

  &__pix-code {
    display: block;
    font-size: 11px;
    word-break: break-all;
    color: var(--text-secondary);
    margin-bottom: 10px;
  }

  &__history {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  &__tx {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 14px 16px;
  }

  &__tx-left {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  &__tx-type {
    font-size: 14px;
    font-weight: 500;

    &--deposit { color: var(--accent); }
    &--withdraw { color: var(--accent-gold); }
  }

  &__tx-right {
    text-align: right;
    display: flex;
    flex-direction: column;
    gap: 4px;
    font-weight: 600;
  }

  &__tx-status {
    font-size: 11px;
    font-weight: 500;

    &--completed { color: var(--accent); }
    &--pending { color: var(--warning); }
    &--failed { color: var(--danger); }
  }
}
</style>
