import {
  getDepositOrder,
  completeDepositOrder,
  rejectDepositOrder,
  listDepositOrders,
  countDepositOrders,
} from '../payment.mjs'
import { findUser } from '../users.mjs'

function pagerFrom(filters = {}) {
  const pageSize = Math.min(100, Math.max(5, Number(filters.pageSize) || Number(filters.limit) || 20))
  const page = Math.max(1, Number(filters.page) || (Number(filters.offset) > 0
    ? Math.floor(Number(filters.offset) / pageSize) + 1
    : 1))
  return { page, pageSize, limit: pageSize, offset: (page - 1) * pageSize }
}

export async function listForAdmin(filters = {}) {
  const pager = pagerFrom(filters)
  const [total, pendingCount] = await Promise.all([
    countDepositOrders(filters),
    countDepositOrders({ status: 'pending' }),
  ])
  const totalPages = Math.max(1, Math.ceil(total / pager.pageSize) || 1)
  const page = Math.min(pager.page, totalPages)
  const items = await listDepositOrders({
    ...filters,
    limit: pager.pageSize,
    offset: (page - 1) * pager.pageSize,
  })
  return { items, total, pendingCount, page, pageSize: pager.pageSize, totalPages }
}

export async function getUserHistory(userId) {
  const user = await findUser(userId)
  if (!user) return null
  const items = await listDepositOrders({ userId, limit: 200 })
  const totalDeposited = items
    .filter((o) => o.status === 'completed')
    .reduce((sum, o) => sum + o.amountBrl, 0)
  return {
    user: { id: user.id, username: user.username, balance: user.balance },
    items,
    totalDeposited,
  }
}

export async function confirmDeposit(orderId, txHash) {
  const order = await getDepositOrder(orderId)
  if (!order) return { ok: false, message: '订单不存在' }
  if (order.status !== 'pending') return { ok: false, message: '订单已处理' }
  const result = await completeDepositOrder(order, txHash || `manual-${Date.now()}`)
  if (!result.ok) {
    const reasonMap = {
      duplicate: '交易哈希重复',
      user: '用户不存在',
      invalid: '订单状态无效',
    }
    return { ok: false, message: reasonMap[result.reason] || result.reason || '确认失败' }
  }
  return { ok: true, credit: result.credit }
}

export async function rejectDeposit(orderId, reason) {
  const order = await getDepositOrder(orderId)
  if (!order) return { ok: false, message: '订单不存在' }
  if (order.status !== 'pending') return { ok: false, message: '订单已处理' }
  const result = await rejectDepositOrder(orderId, reason)
  if (!result.ok) return { ok: false, message: '拒绝失败，订单可能已处理' }
  return { ok: true }
}
