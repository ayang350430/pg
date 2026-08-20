import {
  getWithdrawOrder,
  completeWithdrawOrder,
  rejectWithdrawOrder,
  listWithdrawOrders,
  countWithdrawOrders,
} from '../withdraw.mjs'
import { findUser } from '../users.mjs'

function pagerFrom(filters = {}) {
  const pageSize = Math.min(100, Math.max(5, Number(filters.pageSize) || Number(filters.limit) || 20))
  const page = Math.max(1, Number(filters.page) || (Number(filters.offset) > 0
    ? Math.floor(Number(filters.offset) / pageSize) + 1
    : 1))
  return { page, pageSize, limit: pageSize, offset: (page - 1) * pageSize }
}

// 列出提现订单
export async function listForAdmin(filters = {}) {
  const pager = pagerFrom(filters)
  const [total, pendingCount] = await Promise.all([
    countWithdrawOrders(filters),
    countWithdrawOrders({ status: 'pending' }),
  ])
  const totalPages = Math.max(1, Math.ceil(total / pager.pageSize) || 1)
  const page = Math.min(pager.page, totalPages)
  const items = await listWithdrawOrders({
    ...filters,
    limit: pager.pageSize,
    offset: (page - 1) * pager.pageSize,
  })
  return { items, total, pendingCount, page, pageSize: pager.pageSize, totalPages }
}

// 获取用户提现历史
export async function getUserHistory(userId) {
  const user = await findUser(userId)
  if (!user) return null
  const items = await listWithdrawOrders({ userId, limit: 200 })
  const totalWithdrawn = items
    .filter((o) => o.status === 'completed')
    .reduce((sum, o) => sum + o.amountBrl, 0)
  return {
    user: { id: user.id, username: user.username, balance: user.balance },
    items,
    totalWithdrawn,
  }
}

// 批准提现订单
export async function approveWithdraw(orderId, txHash) {
  const order = await getWithdrawOrder(orderId)
  if (!order) return { ok: false, message: '订单不存在' }
  if (order.status !== 'pending') return { ok: false, message: '订单已处理' }
  const result = await completeWithdrawOrder(order, txHash)
  if (!result.ok) return { ok: false, message: result.reason || '审核失败' }
  return { ok: true, order: result.order }
}

// 拒绝提现订单
export async function rejectWithdraw(orderId, reason) {
  const order = await getWithdrawOrder(orderId)
  if (!order) return { ok: false, message: '订单不存在' }
  if (order.status !== 'pending') return { ok: false, message: '订单已处理' }
  const result = await rejectWithdrawOrder(order, reason || 'rejected')
  if (!result.ok) return { ok: false, message: result.reason || '拒绝失败' }
  return { ok: true }
}
