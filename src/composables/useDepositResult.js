import { useI18n } from 'vue-i18n'
import { useAuthStore, useWalletStore } from '@/stores'
import { useDisplayCurrency } from '@/composables/useDisplayCurrency'
import api from '@/api'
import { rememberDepositOrder, peekDepositOrder, clearDepositOrder } from '@/utils/depositOrder'
import { showAppToast } from '@/composables/useAppToast'

let pollTimer = null
let watchingOrderId = ''

function stopPoll() {
  if (pollTimer) {
    clearInterval(pollTimer)
    pollTimer = null
  }
}

export function useDepositResult() {
  const { t } = useI18n()
  const auth = useAuthStore()
  const wallet = useWalletStore()
  const { unit, usdtToDisplay } = useDisplayCurrency()

  function showDepositFail(message) {
    stopPoll()
    watchingOrderId = ''
    showAppToast({
      type: 'error',
      title: t('depositPage.resultFail'),
      message: message || t('depositPage.resultFail'),
    })
  }

  function showDepositSuccess(amountText = '') {
    stopPoll()
    watchingOrderId = ''
    clearDepositOrder()
    showAppToast({
      type: 'success',
      title: t('depositPage.resultSuccess'),
      message: amountText,
    })
  }

  function creditedText(data) {
    const usdt = Number(data?.amountBrl || 0) + Number(data?.giftBrl || 0)
    if (!usdt) return ''
    return t('depositPage.credited', {
      amount: usdtToDisplay(usdt).toFixed(2),
      unit: unit.value,
    })
  }

  function failText(status) {
    if (status === 'expired') return t('depositPage.resultExpired')
    return t('depositPage.resultRejected')
  }

  async function checkOrder(orderId) {
    const res = await api.getDepositStatus(orderId)
    const status = String(res.data?.status || '')
    if (status === 'completed') {
      showDepositSuccess(creditedText(res.data))
      await Promise.all([
        wallet.fetchBalance().catch(() => {}),
        auth.fetchProfile().catch(() => {}),
      ])
      return status
    }
    if (status === 'expired' || status === 'rejected' || status === 'failed') {
      showDepositFail(failText(status))
      clearDepositOrder()
      return status
    }
    return status
  }

  function watchDepositOrder(orderId) {
    const id = String(orderId || '').trim()
    if (!id) return
    watchingOrderId = id
    rememberDepositOrder(id)
    stopPoll()
    checkOrder(id).catch(() => {})
    pollTimer = setInterval(() => {
      checkOrder(id).catch(() => {})
    }, 3000)
  }

  function startIfPending() {
    const id = peekDepositOrder()
    if (!id) return
    if (watchingOrderId === id && pollTimer) return
    watchDepositOrder(id)
  }

  return {
    showDepositFail,
    showDepositSuccess,
    watchDepositOrder,
    startIfPending,
  }
}
