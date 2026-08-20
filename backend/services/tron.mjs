import { config } from '../config.mjs'
import { completeDepositOrder, matchPendingOrder } from './payment.mjs'

const TRONGRID = 'https://api.trongrid.io'
let lastPollError = ''
let lastPollErrorAt = 0

// 获取最近的USDT转账
export async function fetchRecentUsdtTransfers(limit = 40) {
  const { address, usdtContract } = config.payment
  const url = `${TRONGRID}/v1/accounts/${address}/transactions/trc20?limit=${limit}&contract_address=${usdtContract}`
  const res = await fetch(url, {
    headers: { Accept: 'application/json' },
  })
  if (!res.ok) throw new Error(`TronGrid ${res.status}`)
  const json = await res.json()
  return (json.data || []).map((tx) => ({
    txHash: tx.transaction_id,
    from: tx.from,
    to: tx.to,
    amount: Number(tx.value) / 1e6,
    timestamp: tx.block_timestamp,
  }))
}

// 轮询incoming payments
export async function pollIncomingPayments() {
  try {
    const transfers = await fetchRecentUsdtTransfers()
    let matched = 0
    for (const tx of transfers) {
      if (tx.to !== config.payment.address) continue
      const order = await matchPendingOrder(tx.amount, tx.timestamp)
      if (!order) continue
      const result = await completeDepositOrder(order, tx.txHash)
      if (result.ok) matched += 1
    }
    if (matched > 0) console.log(`[payment] confirmed ${matched} deposit(s)`)
    return matched
  } catch (err) {
    const msg = err.message || String(err)
    const now = Date.now()
    if (msg !== lastPollError || now - lastPollErrorAt > 5 * 60 * 1000) {
      console.warn('[payment] poll error:', msg, '(USDT 自动到账检测暂不可用，不影响游戏)')
      lastPollError = msg
      lastPollErrorAt = now
    }
    return 0
  }
}

// 启动payment poller
export function startPaymentPoller() {
  pollIncomingPayments()
  setInterval(pollIncomingPayments, config.payment.pollIntervalMs)
  console.log(`[payment] USDT monitor → ${config.payment.address} (every ${config.payment.pollIntervalMs / 1000}s)`)
}
