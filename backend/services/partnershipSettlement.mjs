import { query, queryOne, execute } from '../db.mjs'
import { creditMain, WalletError } from './wallet.mjs'
import {
  computeMonthlyCommission,
  resolveCommissionTier,
  round2,
} from './partnershipCommission.mjs'
import {
  aggregateTeamFinance,
  currentYearMonth,
  previousYearMonth,
} from './partnershipStats.mjs'

export async function ensurePartnershipSchema() {
  await execute(`
    CREATE TABLE IF NOT EXISTS partnership_settlements (
      agent_user_id BIGINT NOT NULL,
      period_month CHAR(7) NOT NULL COMMENT 'YYYY-MM',
      net_profit DECIMAL(14,2) NOT NULL DEFAULT 0,
      carryover_balance DECIMAL(14,2) NOT NULL DEFAULT 0 COMMENT '结转至下月的结余(可为负)',
      active_members INT NOT NULL DEFAULT 0,
      commission_rate DECIMAL(5,2) NOT NULL DEFAULT 0,
      commission_amount DECIMAL(14,2) NOT NULL DEFAULT 0,
      paid TINYINT(1) NOT NULL DEFAULT 0,
      paid_at DATETIME NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      PRIMARY KEY (agent_user_id, period_month),
      KEY idx_partnership_settlements_period (period_month)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `).catch(() => {})
}

async function collectDownlineUserIds(agentUserId, maxLevel = 3) {
  const rows = await query(
    `SELECT id, referrer_id FROM users WHERE enabled = 1`,
  )
  const byReferrer = new Map()
  for (const row of rows) {
    const rid = row.referrer_id ? Number(row.referrer_id) : null
    if (!rid) continue
    if (!byReferrer.has(rid)) byReferrer.set(rid, [])
    byReferrer.get(rid).push(Number(row.id))
  }

  const ids = []
  let parentIds = [Number(agentUserId)]
  for (let level = 0; level < maxLevel; level += 1) {
    const next = []
    for (const pid of parentIds) {
      for (const id of byReferrer.get(pid) || []) {
        ids.push(id)
        next.push(id)
      }
    }
    parentIds = next
  }
  return ids
}

/** 写入当月结算快照（不自动入账，供后台审核或定时任务调用） */
export async function upsertPartnershipSettlement(agentUserId, yearMonth = currentYearMonth()) {
  const memberIds = await collectDownlineUserIds(agentUserId)
  const finance = await aggregateTeamFinance(memberIds, yearMonth)

  const prev = previousYearMonth(yearMonth)
  const prevRow = await queryOne(
    `SELECT carryover_balance AS carryover FROM partnership_settlements
     WHERE agent_user_id = ? AND period_month = ?`,
    [agentUserId, prev],
  )
  const lastMonthBalance = round2(prevRow?.carryover ?? 0)

  const tier = resolveCommissionTier(finance.netProfit, finance.activeMembers)
  const payout = computeMonthlyCommission(
    finance.netProfit,
    lastMonthBalance,
    tier.rate,
    finance.activeMembers,
  )

  await execute(
    `INSERT INTO partnership_settlements (
      agent_user_id, period_month, net_profit, carryover_balance,
      active_members, commission_rate, commission_amount
    ) VALUES (?, ?, ?, ?, ?, ?, ?)
    ON DUPLICATE KEY UPDATE
      net_profit = VALUES(net_profit),
      carryover_balance = VALUES(carryover_balance),
      active_members = VALUES(active_members),
      commission_rate = VALUES(commission_rate),
      commission_amount = VALUES(commission_amount),
      updated_at = CURRENT_TIMESTAMP`,
    [
      agentUserId,
      yearMonth,
      finance.netProfit,
      payout.carryover,
      finance.activeMembers,
      tier.rate,
      payout.commission,
    ],
  )

  return {
    agentUserId,
    periodMonth: yearMonth,
    finance,
    tier,
    payout,
    lastMonthBalance,
  }
}

/** 发放合营佣金到代理主钱包（幂等：同月仅发放一次） */
export async function payPartnershipCommission(agentUserId, yearMonth = previousYearMonth()) {
  await upsertPartnershipSettlement(agentUserId, yearMonth)

  const row = await queryOne(
    `SELECT commission_amount, commission_rate, paid FROM partnership_settlements
     WHERE agent_user_id = ? AND period_month = ?`,
    [agentUserId, yearMonth],
  )
  if (!row) return { ok: false, reason: 'not_found' }
  if (row.paid) return { ok: false, reason: 'already_paid' }

  const amount = round2(row.commission_amount)
  if (amount <= 0) {
    await execute(
      `UPDATE partnership_settlements SET paid = 1, paid_at = NOW() WHERE agent_user_id = ? AND period_month = ?`,
      [agentUserId, yearMonth],
    )
    return { ok: true, paid: 0 }
  }

  const idemKey = `partnership:commission:${agentUserId}:${yearMonth}`

  try {
    const credited = await creditMain(agentUserId, amount, {
      uniqueId: idemKey,
      orderNo: yearMonth,
      type: 'partnership_commission',
      remark: `合营佣金 ${yearMonth} (${row.commission_rate}%)`,
    })
    if (credited?.duplicate) return { ok: false, reason: 'duplicate' }
  } catch (err) {
    if (err instanceof WalletError && err.code === 'invalid_amount') {
      return { ok: false, reason: 'invalid_amount' }
    }
    throw err
  }

  await execute(
    `INSERT INTO rebates (id, user_id, money, memo, created_at) VALUES (?, ?, ?, ?, ?)`,
    [
      Date.now(),
      agentUserId,
      amount,
      `合营佣金 ${yearMonth}`,
      new Date().toISOString().slice(0, 19).replace('T', ' '),
    ],
  ).catch(() => {})

  await execute(
    `UPDATE partnership_settlements SET paid = 1, paid_at = NOW() WHERE agent_user_id = ? AND period_month = ?`,
    [agentUserId, yearMonth],
  )

  return { ok: true, paid: amount }
}

export async function getPartnershipSettlementRecord(agentUserId, yearMonth) {
  return queryOne(
    `SELECT agent_user_id, period_month, net_profit, carryover_balance,
            active_members, commission_rate, commission_amount, paid, paid_at
     FROM partnership_settlements
     WHERE agent_user_id = ? AND period_month = ?`,
    [agentUserId, yearMonth],
  )
}

function formatPayResult(result) {
  if (result.ok) {
    return {
      ...result,
      message: result.paid > 0 ? `已发放 ${result.paid} USDT` : '无需发放（佣金为 0 或负结余已结转）',
    }
  }
  const messages = {
    not_found: '未找到结算记录',
    already_paid: '该月已发放，请勿重复操作',
    duplicate: '钱包入账幂等冲突，可能已发放',
    invalid_amount: '发放金额无效',
  }
  return { ...result, message: messages[result.reason] || result.reason || '发放失败' }
}

/** 批量结算指定月份所有有下级的代理 */
export async function settleAllPartnerships(yearMonth = previousYearMonth()) {
  const roots = await query(
    `SELECT DISTINCT referrer_id AS agentUserId FROM users WHERE referrer_id IS NOT NULL AND enabled = 1`,
  )
  const results = []
  for (const row of roots) {
    const agentUserId = Number(row.agentUserId)
    if (!agentUserId) continue
    try {
      results.push({ agentUserId, ...(await payPartnershipCommission(agentUserId, yearMonth)) })
    } catch (err) {
      results.push({ agentUserId, ok: false, error: err?.message || String(err) })
    }
  }
  const summary = {
    month: yearMonth,
    total: results.length,
    paid: results.filter((r) => r.ok && r.paid > 0).length,
    skipped: results.filter((r) => r.ok && !(r.paid > 0)).length,
    failed: results.filter((r) => !r.ok && r.reason !== 'already_paid').length,
    alreadyPaid: results.filter((r) => r.reason === 'already_paid').length,
  }
  return { month: yearMonth, results: results.map(formatPayResult), summary }
}

export async function payPartnershipCommissionWithMessage(agentUserId, yearMonth) {
  return formatPayResult(await payPartnershipCommission(agentUserId, yearMonth))
}
