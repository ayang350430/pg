/**
 * 为 demo 代理造合营测试下级 + 本月充投数据（可重复执行，幂等更新）
 * 用法: node backend/scripts/seed-partnership-demo.mjs
 */
import bcrypt from 'bcryptjs'
import { query, queryOne, execute } from '../db.mjs'
import { ensurePartnershipSettings } from '../services/partnershipSettings.mjs'

const DEMO_ID = 1
const SUBS = [
  { id: 9001, username: 'qa_sub1', inviteCode: 'QASUB001' },
  { id: 9002, username: 'qa_sub2', inviteCode: 'QASUB002' },
  { id: 9003, username: 'qa_sub3', inviteCode: 'QASUB003' },
  { id: 9004, username: 'qa_sub4', inviteCode: 'QASUB004' },
  { id: 9005, username: 'qa_sub5', inviteCode: 'QASUB005' },
  { id: 9006, username: 'qa_sub6', inviteCode: 'QASUB006' },
]

/** 二级下级（挂在 qa_sub1 / qa_sub2 下） */
const SUBS_T2 = [
  { id: 9101, username: 'qa_t2_a', inviteCode: 'QAT2A001', parentId: 9001 },
  { id: 9102, username: 'qa_t2_b', inviteCode: 'QAT2B002', parentId: 9001 },
  { id: 9103, username: 'qa_t2_c', inviteCode: 'QAT2C003', parentId: 9002 },
]

/** 三级下级（挂在 qa_t2_a 下） */
const SUBS_T3 = [
  { id: 9201, username: 'qa_t3_a', inviteCode: 'QAT3A001', parentId: 9101 },
]

function monthStamp() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

function nowSql() {
  const d = new Date()
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}

async function upsertSub(user, passwordHash, parentId = DEMO_ID) {
  const existing = await queryOne('SELECT id FROM users WHERE id = ? OR username = ?', [user.id, user.username])
  if (existing) {
    await execute(
      `UPDATE users SET referrer_id = ?, enabled = 1, total_recharge = 2000, total_bet = 5000 WHERE id = ?`,
      [parentId, user.id],
    )
    return user.id
  }
  await execute(
    `INSERT INTO users (
      id, uid, username, password_hash, phone, vip_level, member_since,
      balance, game_balance, total_recharge, total_bet, invite_code, referrer_id, enabled
    ) VALUES (?, ?, ?, ?, ?, 0, CURDATE(), 100, 0, 2000, 5000, ?, ?, 1)`,
    [user.id, `Q${user.id}`, user.username, passwordHash, '+55 11 9000-0000', user.inviteCode, parentId],
  )
  return user.id
}

async function upsertReferralRow(userId, username, referrerId, tier) {
  const row = await queryOne('SELECT id FROM referrals WHERE user_id = ?', [userId])
  const today = new Date().toISOString().slice(0, 10)
  if (row) {
    await execute(
      'UPDATE referrals SET referrer_id = ?, tier = ?, total_recharge = 2000, total_bet = 5000 WHERE user_id = ?',
      [referrerId, tier, userId],
    )
    return
  }
  await execute(
    `INSERT INTO referrals (id, user_id, referrer_id, tier, username, phone, total_recharge, total_bet, created_at)
     VALUES (?, ?, ?, ?, ?, '', 2000, 5000, ?)`,
    [Date.now() + userId, userId, referrerId, tier, username, today],
  )
}

async function seedMonthlyActivity(userId, index) {
  const completedAt = nowSql()
  const betAt = nowSql()
  const depId = 8800000000 + userId
  const betId = 9900000000 + userId

  await execute(
    `DELETE FROM deposit_orders WHERE user_id = ? AND id = ?`,
    [userId, depId],
  )
  await execute(
    `INSERT INTO deposit_orders (
      id, user_id, amount_brl, gift_brl, pay_amount, pay_currency, pay_network, pay_address,
      status, created_at, expires_at, completed_at
    ) VALUES (?, ?, 1500, 50, 1500, 'USDT', 'TRC20', 'TTest', 'completed', ?, 0, ?)`,
    [depId, userId, completedAt, completedAt],
  )

  // 会员输钱 → 平台视角 totalWinLoss 为正；每人 net -5000
  await execute('DELETE FROM bets WHERE user_id = ? AND id = ?', [userId, betId])
  await execute(
    `INSERT INTO bets (id, user_id, game_name, bet_amount, net_amount, created_at)
     VALUES (?, ?, 'QA Test Game', 8000, ?, ?)`,
    [betId, userId, -5000 - index * 100, betAt],
  )
}

async function main() {
  await ensurePartnershipSettings()

  const demo = await queryOne('SELECT id, username FROM users WHERE id = ? OR username = ?', [DEMO_ID, 'demo'])
  if (!demo) {
    console.error('[seed] demo 用户不存在，请先初始化数据库')
    process.exit(1)
  }

  const passwordHash = await bcrypt.hash('123456', 10)
  const ids = []
  for (const sub of SUBS) {
    const id = await upsertSub(sub, passwordHash, DEMO_ID)
    await upsertReferralRow(id, sub.username, DEMO_ID, 1)
    await seedMonthlyActivity(id, ids.length)
    ids.push(id)
  }

  for (const sub of SUBS_T2) {
    const id = await upsertSub(sub, passwordHash, sub.parentId)
    await upsertReferralRow(id, sub.username, sub.parentId, 2)
    await seedMonthlyActivity(id, ids.length)
    ids.push(id)
  }

  for (const sub of SUBS_T3) {
    const id = await upsertSub(sub, passwordHash, sub.parentId)
    await upsertReferralRow(id, sub.username, sub.parentId, 3)
    await seedMonthlyActivity(id, ids.length)
    ids.push(id)
  }

  const tier1 = await query('SELECT id, username FROM users WHERE referrer_id = ?', [DEMO_ID])
  const tier2Ids = tier1.map((r) => r.id)
  let tier2 = []
  if (tier2Ids.length) {
    const ph = tier2Ids.map(() => '?').join(',')
    tier2 = await query(`SELECT id, username, referrer_id FROM users WHERE referrer_id IN (${ph})`, tier2Ids)
  }

  console.log('[seed] demo 一级下级:', tier1.length, '人')
  console.log('[seed] demo 二/三级(团队Tab):', tier2.length + SUBS_T3.length, '人')
  console.log('[seed] 本月:', monthStamp())
  console.log('[seed] 一级 ID:', tier1.map((r) => r.id).join(', '))
  console.log('[seed] 团队 Tab 可见: qa_t2_a, qa_t2_b, qa_t2_c, qa_t3_a')
  console.log('[seed] 完成 — 请运行 test-partnership-api.mjs 验证接口')
  process.exit(0)
}

main().catch((e) => {
  console.error('[seed] failed:', e.message)
  process.exit(1)
})
