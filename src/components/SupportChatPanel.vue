<script setup>
import { ref, computed, watch, nextTick, onUnmounted } from 'vue'
import { useI18n } from 'vue-i18n'
import api from '@/api'
import { useSupportUi, closeSupportChat } from '@/composables/useSupport'
import { resolvePayQrSrc, hasPayQr } from '@/utils/payQr'
import { displaySupportMessage } from '@/utils/supportMessage'

const { t } = useI18n()
const { chatOpen, pendingDeposit } = useSupportUi()

const session = ref(null)
const messages = ref([])
const draft = ref('')
const loading = ref(false)
const sending = ref(false)
const err = ref('')
const scroller = ref(null)
const qrOpen = ref(false)
const qrStep = ref('amount')
const qrLoading = ref(false)
const qrSubmitting = ref(false)
const qrList = ref([])
const qrErr = ref('')
const cnyAmount = ref('')
const cnyChannel = ref('wechat')
const depositCfg = ref(null)
const depositOrder = ref(null)
const paidDone = ref(false)
const consumingDeposit = ref(false)
let pollTimer = null
let orderPollTimer = null

const cnyRate = computed(() => Number(depositCfg.value?.cny?.cnyPerUsdt) || 7.2)
const minDepositUsdt = computed(() => Number(depositCfg.value?.cny?.minDeposit) || 50)
const minDepositCny = computed(() => Math.round(minDepositUsdt.value * cnyRate.value * 100) / 100)
const activeQr = computed(() => qrList.value.find((item) => item.key === cnyChannel.value) || qrList.value[0] || null)

function hasDepositKeyword(text) {
  return String(text || '').includes('充值')
}

function fmtTime(iso) {
  if (!iso) return ''
  try {
    return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  } catch {
    return ''
  }
}

function scrollBottom() {
  const el = scroller.value
  if (el) el.scrollTop = el.scrollHeight
}

async function bootstrap() {
  loading.value = true
  err.value = ''
  messages.value = []
  session.value = null
  try {
    const res = await api.supportChat.open()
    session.value = res.data?.session || null
    messages.value = res.data?.messages || []
    await nextTick()
    scrollBottom()
    startPoll()
  } catch (e) {
    err.value = e.message || t('supportWidget.chatError')
  } finally {
    loading.value = false
  }
}

async function poll() {
  if (!session.value?.id) return
  const afterId = messages.value.length ? messages.value[messages.value.length - 1].id : 0
  try {
    const res = await api.supportChat.messages(session.value.id, { afterId })
    const incoming = res.data?.messages || []
    if (incoming.length) {
      messages.value = [...messages.value, ...incoming]
      await nextTick()
      scrollBottom()
    }
    if (res.data?.session) session.value = { ...session.value, ...res.data.session }
    if (session.value?.status === 'closed') stopPoll()
  } catch {
    /* ignore */
  }
}

function startPoll() {
  stopPoll()
  pollTimer = setInterval(poll, 2500)
}

function stopPoll() {
  if (pollTimer) {
    clearInterval(pollTimer)
    pollTimer = null
  }
}

async function sendMessage(text, { skipDepositFlow = false } = {}) {
  const content = String(text || '').trim()
  if (!content || !session.value?.id || sending.value) return false
  if (session.value.status === 'closed') {
    err.value = t('supportWidget.sessionClosed')
    return false
  }
  sending.value = true
  err.value = ''
  try {
    const res = await api.supportChat.send(session.value.id, content)
    if (res.data?.message) {
      messages.value = [...messages.value, res.data.message]
      await nextTick()
      scrollBottom()
    }
    if (res.data?.session) session.value = { ...session.value, ...res.data.session }
    if (!skipDepositFlow && hasDepositKeyword(content)) await openDepositFlow()
    return true
  } catch (e) {
    err.value = e.message || t('supportWidget.sendFail')
    return false
  } finally {
    sending.value = false
  }
}

async function send() {
  const text = draft.value.trim()
  if (!text) return
  const ok = await sendMessage(text)
  if (ok) draft.value = ''
}

async function consumePendingDeposit() {
  const preset = pendingDeposit.value
  if (!preset?.amountCny || consumingDeposit.value) return
  if (!session.value?.id || loading.value) return
  consumingDeposit.value = true
  pendingDeposit.value = null
  try {
    const cny = Number(preset.amountCny)
    const channelLabel = preset.channel === 'alipay' ? t('wallet.cnyAlipay') : t('wallet.cnyWechat')
    await sendMessage(`充值 ${cny.toFixed(2)} CNY（${channelLabel}）`, { skipDepositFlow: true })
    await openDepositFlow(preset)
  } finally {
    consumingDeposit.value = false
  }
}

function stopOrderPoll() {
  if (orderPollTimer) {
    clearInterval(orderPollTimer)
    orderPollTimer = null
  }
}

function startOrderPoll(orderId) {
  stopOrderPoll()
  if (!orderId) return
  orderPollTimer = setInterval(async () => {
    try {
      const res = await api.getDepositStatus(orderId)
      depositOrder.value = { ...depositOrder.value, ...res.data }
      if (['completed', 'expired', 'rejected'].includes(res.data.status)) stopOrderPoll()
    } catch {
      /* ignore */
    }
  }, 5000)
}

async function openDepositFlow(preset) {
  qrOpen.value = true
  qrStep.value = 'amount'
  qrLoading.value = true
  qrSubmitting.value = false
  qrErr.value = ''
  cnyAmount.value = preset?.amountCny ? String(preset.amountCny) : ''
  if (preset?.channel) cnyChannel.value = preset.channel
  depositOrder.value = null
  paidDone.value = false
  stopOrderPoll()
  try {
    const res = await api.getPaymentInfo()
    depositCfg.value = res.data?.deposit || null
    const qr = depositCfg.value?.cny?.qrcode || {}
    qrList.value = (await Promise.all(['wechat', 'alipay'].map(async (key) => {
      const item = qr[key]
      if (item?.ready === false || item?.enabled === false) return null
      if (!hasPayQr(item)) return null
      const url = await resolvePayQrSrc(item)
      if (!url) return null
      return {
        key,
        url,
        label: item.label || (key === 'wechat' ? t('wallet.cnyWechat') : t('wallet.cnyAlipay')),
      }
    }))).filter(Boolean)
    if (qrList.value.length && !qrList.value.some((item) => item.key === cnyChannel.value)) {
      cnyChannel.value = qrList.value[0].key
    }
    if (!qrList.value.length) qrErr.value = t('supportWidget.depositQrEmpty')
    else if (preset?.amountCny) await submitDepositAmount(preset.gift)
  } catch {
    qrList.value = []
    qrErr.value = t('supportWidget.depositQrEmpty')
  } finally {
    qrLoading.value = false
  }
}

async function submitDepositAmount(gift = 0) {
  const giftVal = typeof gift === 'number' ? gift : 0
  const cny = Number(cnyAmount.value)
  if (!cny || cny < minDepositCny.value) {
    qrErr.value = t('supportWidget.depositAmountMin', { min: minDepositCny.value.toFixed(2) })
    return
  }
  if (!activeQr.value) {
    qrErr.value = t('supportWidget.depositQrEmpty')
    return
  }
  qrSubmitting.value = true
  qrErr.value = ''
  try {
    const usdtVal = Math.round((cny / cnyRate.value) * 1e6) / 1e6
    const res = await api.deposit(usdtVal, giftVal, {
      payMethod: 'cny',
      cnyChannel: cnyChannel.value,
    })
    depositOrder.value = res.data
    paidDone.value = false
    qrStep.value = 'qr'
    startOrderPoll(res.data.orderId)
  } catch (e) {
    qrErr.value = e.message || t('supportWidget.sendFail')
  } finally {
    qrSubmitting.value = false
  }
}

function markPaid() {
  paidDone.value = true
}

function backToAmount() {
  stopOrderPoll()
  qrStep.value = 'amount'
  paidDone.value = false
}

function closeDepositQr() {
  stopOrderPoll()
  qrOpen.value = false
  qrStep.value = 'amount'
  qrSubmitting.value = false
  paidDone.value = false
  depositOrder.value = null
}

function onClose() {
  stopPoll()
  closeDepositQr()
  closeSupportChat()
}

watch(chatOpen, async (open) => {
  if (open) {
    await bootstrap()
    await consumePendingDeposit()
  } else {
    stopPoll()
    closeDepositQr()
  }
})

watch(pendingDeposit, async (preset) => {
  if (preset?.amountCny && chatOpen.value && session.value?.id && !loading.value) {
    await consumePendingDeposit()
  }
})

onUnmounted(() => {
  stopPoll()
  stopOrderPoll()
})
</script>

<template>
  <Teleport to="body">
    <div v-if="chatOpen" class="support-chat">
      <div class="support-chat__panel" role="dialog" aria-modal="true">
        <header class="support-chat__head">
          <div>
            <h3>{{ t('supportWidget.onlineTitle') }}</h3>
            <p v-if="session?.status === 'closed'" class="support-chat__status support-chat__status--closed">
              {{ t('supportWidget.sessionClosed') }}
            </p>
            <p v-else class="support-chat__status">{{ t('supportWidget.onlineStatus') }}</p>
          </div>
          <button type="button" class="support-chat__x" :aria-label="t('common.close')" @click="onClose">×</button>
        </header>

        <div ref="scroller" class="support-chat__body">
          <p v-if="loading" class="support-chat__tip">{{ t('supportWidget.loading') }}</p>
          <p v-else-if="err && !messages.length" class="support-chat__tip support-chat__tip--err">{{ err }}</p>
          <template v-else>
            <p v-if="!messages.length" class="support-chat__tip">{{ t('supportWidget.empty') }}</p>
            <div
              v-for="m in messages"
              :key="m.id"
              class="support-chat__row"
              :class="m.senderType === 'user' ? 'support-chat__row--me' : 'support-chat__row--agent'"
            >
              <div class="support-chat__bubble">
                <p>{{ displaySupportMessage(m.content, t) }}</p>
                <time>{{ fmtTime(m.createdAt) }}</time>
              </div>
            </div>
          </template>
        </div>

        <p v-if="err && messages.length" class="support-chat__err">{{ err }}</p>

        <footer class="support-chat__foot">
          <input
            v-model="draft"
            type="text"
            :placeholder="t('supportWidget.placeholder')"
            :disabled="sending || session?.status === 'closed'"
            maxlength="2000"
            @keydown.enter.prevent="send"
          />
          <button
            type="button"
            class="support-chat__send"
            :disabled="sending || !draft.trim() || session?.status === 'closed'"
            @click="send"
          >
            {{ t('supportWidget.send') }}
          </button>
        </footer>
      </div>

      <div v-if="qrOpen" class="support-qr" role="dialog" aria-modal="true" :aria-label="t('supportWidget.depositQrTitle')">
        <div class="support-qr__panel">
          <header class="support-qr__head">
            <h4>{{ qrStep === 'amount' ? t('supportWidget.depositAmountTitle') : t('supportWidget.depositQrTitle') }}</h4>
            <button type="button" class="support-qr__x" :aria-label="t('common.close')" @click="closeDepositQr">×</button>
          </header>

          <template v-if="qrStep === 'amount'">
            <p class="support-qr__hint">{{ t('supportWidget.depositAmountHint') }}</p>
            <p v-if="qrLoading" class="support-qr__tip">{{ t('supportWidget.loading') }}</p>
            <template v-else>
              <p v-if="qrErr" class="support-qr__tip support-qr__tip--err">{{ qrErr }}</p>
              <div v-if="qrList.length" class="support-qr__channels">
                <button
                  v-for="item in qrList"
                  :key="item.key"
                  type="button"
                  class="support-qr__chip"
                  :class="{ 'support-qr__chip--active': cnyChannel === item.key }"
                  @click="cnyChannel = item.key"
                >
                  {{ item.label }}
                </button>
              </div>
              <label class="support-qr__field">
                <span>{{ t('supportWidget.depositAmountLabel') }}</span>
                <input
                  v-model="cnyAmount"
                  type="number"
                  min="1"
                  step="1"
                  inputmode="decimal"
                  :placeholder="t('supportWidget.depositAmountMin', { min: minDepositCny.toFixed(2) })"
                  :disabled="qrSubmitting || !qrList.length"
                  @keydown.enter.prevent="submitDepositAmount"
                />
              </label>
              <button
                type="button"
                class="support-qr__ok"
                :disabled="qrSubmitting || !qrList.length || !cnyAmount"
                @click="submitDepositAmount"
              >
                {{ qrSubmitting ? t('common.loading') : t('supportWidget.depositAmountSubmit') }}
              </button>
            </template>
          </template>

          <template v-else>
            <p class="support-qr__hint">{{ t('depositPage.wechatHint') }}</p>
            <div v-if="depositOrder" class="support-qr__meta">
              <p>
                <span>{{ t('wallet.cnyPayAmount') }}</span>
                <strong>{{ Number(depositOrder.payAmount || 0).toFixed(2) }} CNY</strong>
              </p>
              <p>
                <span>{{ t('wallet.cnyOrderRef') }}</span>
                <strong>ORDER-{{ depositOrder.orderId }}</strong>
              </p>
            </div>
            <figure v-if="activeQr" class="support-qr__item">
              <img :src="activeQr.url" :alt="activeQr.label" />
              <figcaption>{{ activeQr.label }}</figcaption>
            </figure>
            <p
              v-if="depositOrder?.status === 'completed'"
              class="support-qr__tip support-qr__tip--ok"
            >
              {{ t('wallet.orderCompleted') }}
            </p>
            <p
              v-else-if="depositOrder?.status === 'rejected'"
              class="support-qr__tip support-qr__tip--err"
            >
              {{ t('wallet.orderRejected') }}
            </p>
            <p v-else-if="paidDone" class="support-qr__tip">{{ t('depositPage.waitManual') }}</p>
            <p v-else class="support-qr__tip">{{ t('wallet.cnyManualPending') }}</p>
            <div class="support-qr__actions">
              <button
                v-if="depositOrder?.status !== 'completed' && depositOrder?.status !== 'rejected'"
                type="button"
                class="support-qr__ok"
                @click="markPaid"
              >
                {{ t('depositPage.paidDone') }}
              </button>
              <button type="button" class="support-qr__back" @click="backToAmount">
                {{ t('depositPage.back') }}
              </button>
            </div>
          </template>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped lang="scss">
.support-chat {
  position: fixed;
  inset: 0;
  z-index: 230;
  isolation: isolate;
  background: rgba(0, 0, 0, 0.42);
  display: flex;
  align-items: flex-end;
  justify-content: center;
  padding: 10px;
  padding-bottom: max(10px, env(safe-area-inset-bottom));

  &__panel {
    width: min(440px, 100%);
    height: min(72vh, 620px);
    display: flex;
    flex-direction: column;
    background: var(--bg-card, #fff);
    border-radius: 16px;
    overflow: hidden;
    box-shadow: 0 12px 40px rgba(0, 0, 0, 0.22);
  }

  &__head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 8px;
    padding: 14px 14px 10px;
    border-bottom: 1px solid var(--border, rgba(0, 0, 0, 0.06));
    background: linear-gradient(180deg, #ecfdf5, #fff);

    h3 {
      margin: 0;
      font-size: 15px;
      font-weight: 700;
      color: #14532d;
    }
  }

  &__status {
    margin: 4px 0 0;
    font-size: 11px;
    color: #16a34a;

    &--closed {
      color: #b45309;
    }
  }

  &__x {
    width: 32px;
    height: 32px;
    border: none;
    border-radius: 50%;
    background: rgba(0, 0, 0, 0.06);
    font-size: 20px;
    line-height: 1;
    cursor: pointer;
  }

  &__body {
    flex: 1;
    overflow-y: auto;
    padding: 12px;
    display: flex;
    flex-direction: column;
    gap: 8px;
    background: #f8fafc;
  }

  &__tip {
    margin: auto;
    font-size: 13px;
    color: #64748b;
    text-align: center;

    &--err {
      color: #dc2626;
    }
  }

  &__row {
    display: flex;

    &--me {
      justify-content: flex-end;

      .support-chat__bubble {
        background: #16a34a;
        color: #fff;

        time {
          color: rgba(255, 255, 255, 0.75);
        }
      }
    }

    &--agent {
      justify-content: flex-start;

      .support-chat__bubble {
        background: #fff;
        color: #0f172a;
        border: 1px solid rgba(0, 0, 0, 0.06);
      }
    }
  }

  &__bubble {
    max-width: 78%;
    padding: 8px 10px;
    border-radius: 12px;
    box-shadow: 0 1px 2px rgba(0, 0, 0, 0.04);

    p {
      margin: 0;
      font-size: 13px;
      line-height: 1.45;
      white-space: pre-wrap;
      word-break: break-word;
    }

    time {
      display: block;
      margin-top: 4px;
      font-size: 10px;
      color: #94a3b8;
      text-align: right;
    }
  }

  &__err {
    margin: 0;
    padding: 0 12px 4px;
    font-size: 12px;
    color: #dc2626;
  }

  &__foot {
    display: flex;
    gap: 8px;
    padding: 10px 12px;
    border-top: 1px solid var(--border, rgba(0, 0, 0, 0.06));
    background: #fff;

    input {
      flex: 1;
      min-width: 0;
      height: 40px;
      border: 1px solid #e2e8f0;
      border-radius: 10px;
      padding: 0 12px;
      font-size: 14px;
      outline: none;

      &:focus {
        border-color: #22c55e;
      }
    }
  }

  &__send {
    height: 40px;
    padding: 0 14px;
    border: none;
    border-radius: 10px;
    background: #16a34a;
    color: #fff;
    font-size: 13px;
    font-weight: 600;
    cursor: pointer;

    &:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }
  }
}

.support-qr {
  position: absolute;
  inset: 0;
  z-index: 2;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  background: rgba(15, 23, 42, 0.55);

  &__panel {
    width: min(360px, 100%);
    max-height: min(80vh, 560px);
    overflow-y: auto;
    padding: 16px 16px 14px;
    border-radius: 16px;
    background: #fff;
    box-shadow: 0 16px 40px rgba(0, 0, 0, 0.28);
  }

  &__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;

    h4 {
      margin: 0;
      font-size: 16px;
      font-weight: 700;
      color: #14532d;
    }
  }

  &__x {
    width: 32px;
    height: 32px;
    border: none;
    border-radius: 50%;
    background: rgba(0, 0, 0, 0.06);
    font-size: 20px;
    line-height: 1;
    cursor: pointer;
  }

  &__hint {
    margin: 8px 0 12px;
    font-size: 12px;
    line-height: 1.5;
    color: #64748b;
  }

  &__tip {
    margin: 16px 0;
    font-size: 13px;
    color: #64748b;
    text-align: center;

    &--err {
      color: #b45309;
    }

    &--ok {
      color: #16a34a;
    }
  }

  &__channels {
    display: flex;
    gap: 8px;
    margin-bottom: 12px;
  }

  &__chip {
    flex: 1;
    height: 36px;
    border: 1px solid #e2e8f0;
    border-radius: 10px;
    background: #f8fafc;
    font-size: 13px;
    font-weight: 600;
    color: #334155;
    cursor: pointer;

    &--active {
      border-color: #16a34a;
      background: #ecfdf5;
      color: #14532d;
    }
  }

  &__field {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin-bottom: 4px;

    span {
      font-size: 12px;
      color: #64748b;
    }

    input {
      height: 42px;
      border: 1px solid #e2e8f0;
      border-radius: 10px;
      padding: 0 12px;
      font-size: 16px;
      outline: none;

      &:focus {
        border-color: #22c55e;
      }
    }
  }

  &__meta {
    margin: 0 0 12px;
    padding: 10px 12px;
    border-radius: 10px;
    background: #f8fafc;

    p {
      display: flex;
      justify-content: space-between;
      gap: 8px;
      margin: 0;

      & + p {
        margin-top: 6px;
      }

      span {
        font-size: 12px;
        color: #64748b;
      }

      strong {
        font-size: 13px;
        color: #0f172a;
      }
    }
  }

  &__grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(132px, 1fr));
    gap: 12px;
  }

  &__item {
    margin: 0 auto 4px;
    text-align: center;
    width: min(280px, 100%);

    img {
      display: block;
      width: 100%;
      height: auto;
      aspect-ratio: 1;
      object-fit: contain;
      image-rendering: pixelated;
      image-rendering: crisp-edges;
      border-radius: 8px;
      background: #fff;
      border: 1px solid #e2e8f0;
    }

    figcaption {
      margin-top: 8px;
      font-size: 13px;
      font-weight: 600;
      color: #0f172a;
    }
  }

  &__actions {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin-top: 14px;
  }

  &__ok,
  &__back {
    width: 100%;
    height: 40px;
    border: none;
    border-radius: 10px;
    font-size: 14px;
    font-weight: 600;
    cursor: pointer;
  }

  &__ok {
    margin-top: 14px;
    background: #16a34a;
    color: #fff;
  }

  &__actions &__ok {
    margin-top: 0;
  }

  &__back {
    background: #f1f5f9;
    color: #334155;
  }
}
</style>
