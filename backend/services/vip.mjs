import { query, queryOne } from '../db.mjs'
import { findUser, updateUser } from './users.mjs'
import { creditMain, WalletError } from './wallet.mjs'

// 将数据库行转换为VIP对象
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

let vipLevelsCache = null
let vipLevelsCacheAt = 0
const VIP_CACHE_MS = 60_000

// 获取所有VIP等级
export async function getVipLevels() {
  const now = Date.now()
  if (vipLevelsCache && now - vipLevelsCacheAt < VIP_CACHE_MS) return vipLevelsCache
  const rows = await query('SELECT * FROM vip_levels ORDER BY level ASC')
  vipLevelsCache = rows.map(rowToVip)
  vipLevelsCacheAt = now
  return vipLevelsCache
}

// 获取指定VIP等级
export async function getVipLevel(level) {
  const levels = await getVipLevels()
  return levels.find((v) => v.level === Number(level)) || null
}

// 重新计算VIP等级
export async function recalcVipLevel(user) {
  const levels = (await getVipLevels()).slice().sort((a, b) => b.level - a.level)
  let nextLevel = user.vipLevel || 0
  for (const lv of levels) {
    if ((user.totalRecharge || 0) >= lv.totalRecharge && (user.totalBet || 0) >= lv.totalBet) {
      nextLevel = Math.max(nextLevel, lv.level)
    }
  }
  if (nextLevel !== user.vipLevel) {
    return updateUser(user.id, { vipLevel: nextLevel })
  }
  return user
}

// 应用升级奖励
export async function applyUpgradeBonus(user) {
  const vip = await getVipLevel(user.vipLevel || 0)
  if (!vip?.upgradeBonus || user.upgradeBonusClaimed?.includes(user.vipLevel)) return user

  const level = user.vipLevel || 0
  const bonus = vip.upgradeBonus

  try {
    await creditMain(user.id, bonus, {
      uniqueId: `vip:bonus:${user.id}:${level}`,
      orderNo: `vip-${level}`,
      type: 'vip_bonus',
      remark: `VIP${level} 升级奖励(不可提现)`,
      giftAmount: bonus,
    })
  } catch (err) {
    if (err instanceof WalletError && err.code === 'invalid_amount') return user
    throw err
  }

  const claimed = [...(user.upgradeBonusClaimed || []), level]
  return updateUser(user.id, { upgradeBonusClaimed: claimed })
}
