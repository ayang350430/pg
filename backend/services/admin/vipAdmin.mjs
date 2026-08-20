import { query, queryOne, execute } from '../../db.mjs'

// 映射VIP行
function rowToVip(row) {
  return {
    level: row.level,
    name: row.name,
    upgradeBonus: Number(row.upgrade_bonus),
    singleWithdraw: Number(row.single_withdraw),
    dayWithdraw: Number(row.day_withdraw),
    dayWithdrawCount: row.day_withdraw_count,
    dailyWithdrawLimit: Number(row.daily_withdraw_limit),
    withdrawFee: Number(row.withdraw_fee),
    totalRecharge: Number(row.total_recharge),
    totalBet: Number(row.total_bet),
  }
}

// 列出VIP等级
export async function listVipLevels() {
  const rows = await query('SELECT * FROM vip_levels ORDER BY level ASC')
  return rows.map(rowToVip)
}

// 获取VIP等级
export async function getVipLevel(level) {
  const row = await queryOne('SELECT * FROM vip_levels WHERE level = ?', [Number(level)])
  return row ? rowToVip(row) : null
}

// 创建VIP等级
export async function createVipLevel(data) {
  await execute(
    `INSERT INTO vip_levels (
      level, name, upgrade_bonus, single_withdraw, day_withdraw, day_withdraw_count,
      daily_withdraw_limit, withdraw_fee, total_recharge, total_bet
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      data.level,
      data.name,
      data.upgradeBonus || 0,
      data.singleWithdraw || 0,
      data.dayWithdraw || 0,
      data.dayWithdrawCount || 3,
      data.dailyWithdrawLimit || 0,
      data.withdrawFee || 0,
      data.totalRecharge || 0,
      data.totalBet || 0,
    ],
  )
  return getVipLevel(data.level)
}

// 更新VIP等级
export async function updateVipLevel(level, data) {
  await execute(
    `UPDATE vip_levels SET
      name = ?, upgrade_bonus = ?, single_withdraw = ?, day_withdraw = ?,
      day_withdraw_count = ?, daily_withdraw_limit = ?, withdraw_fee = ?,
      total_recharge = ?, total_bet = ?
     WHERE level = ?`,
    [
      data.name,
      data.upgradeBonus,
      data.singleWithdraw,
      data.dayWithdraw,
      data.dayWithdrawCount,
      data.dailyWithdrawLimit,
      data.withdrawFee,
      data.totalRecharge,
      data.totalBet,
      Number(level),
    ],
  )
  return getVipLevel(level)
}

// 删除VIP等级
export async function deleteVipLevel(level) {
  const count = await queryOne('SELECT COUNT(*) AS c FROM vip_levels')
  if (Number(count.c) <= 1) return { ok: false, reason: 'min_one' }
  await execute('DELETE FROM vip_levels WHERE level = ?', [Number(level)])
  return { ok: true }
}
