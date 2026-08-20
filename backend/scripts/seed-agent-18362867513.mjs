/**
 * 给指定合营账号造 100 个下级，本月预估佣金约 ¥70,000（底层 USDT 记账）
 * 在香港机: node backend/scripts/seed-agent-18362867513.mjs
 */
import bcrypt from 'bcryptjs'
import { query, queryOne, execute } from '../db.mjs'
import { getGameCurrencySettings } from '../services/gameCurrencySettings.mjs'

const AGENT_USERNAME = '18362867513'
const TEAM_SIZE = 100
const TARGET_CNY = 70000
const TIER1 = 70
const TIER2 = 25
const TIER3 = 5
const SEED_PREFIX = 'm1836_'
const PASSWORD = '123456'

function round2(n) {
  return Math.round(Number(n) * 100) / 100
}

function pad(n) {
  return String(n).padStart(2, '0')
}

function nowSql(d = new Date()) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}

function monthStamp(d = new Date()) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`
}

async function cnyRate() {
  try {
    const fx = await getGameCurrencySettings()
    const line = (fx.lines || []).find((l) => l.code === 'CNY')
    const r = Number(line?.usdtRate) || 0
    if (r > 1.01) return r
  } catch { /* ignore */ }
  return 7.25
}

async function ensureAgent(passwordHash) {
  let agent = await queryOne(
    'SELECT id, username, invite_code FROM users WHERE username = ? LIMIT 1',
    [AGENT_USERNAME],
  )
  if (agent) return agent

  const id = Date.now() * 1000 + 113
  const invite = `U${Date.now().toString(36).toUpperCase()}113`
  await execute(
    `INSERT INTO users (
      id, uid, username, password_hash, phone, vip_level, member_since,
      balance, game_balance, total_recharge, total_bet, invite_code, enabled
    ) VALUES (?, ?, ?, ?, ?, 0, CURDATE(), 0, 0, 0, 0, ?, 1)`,
    [id, `A${String(id).slice(-6)}`, AGENT_USERNAME, passwordHash, AGENT_USERNAME, invite],
  )
  agent = await queryOne('SELECT id, username, invite_code FROM users WHERE id = ?', [id])
  console.log('[seed] created agent', agent)
  return agent
}

async function cleanupOldSeed(agentId) {
  const rows = await query(
    'SELECT id FROM users WHERE username LIKE ? OR (referrer_id = ? AND username LIKE ?)',
    [`${SEED_PREFIX}%`, agentId, `${SEED_PREFIX}%`],
  )
  const ids = rows.map((r) => Number(r.id))
  // also descendants with prefix
  const extra = await query('SELECT id FROM users WHERE username LIKE ?', [`${SEED_PREFIX}%`])
  for (const r of extra) {
    const id = Number(r.id)
    if (!ids.includes(id)) ids.push(id)
  }
  if (!ids.length) return 0
  const ph = ids.map(() => '?').join(',')
  await execute('SET FOREIGN_KEY_CHECKS = 0')
  for (const table of ['bets', 'deposit_orders', 'referrals', 'transactions', 'rebates']) {
    await execute(`DELETE FROM ${table} WHERE user_id IN (${ph})`, ids).catch(() => {})
  }
  await execute(`DELETE FROM users WHERE id IN (${ph})`, ids)
  await execute('SET FOREIGN_KEY_CHECKS = 1')
  return ids.length
}

async function main() {
  const rate = await cnyRate()
  const commissionUsdt = round2(TARGET_CNY / rate)
  // 35% 档（净盈利 1–30000 USDT）
  const netProfitUsdt = round2(commissionUsdt / 0.35)
  const passwordHash = await bcrypt.hash(PASSWORD, 8)
  const agent = await ensureAgent(passwordHash)
  const agentId = Number(agent.id)

  const removed = await cleanupOldSeed(agentId)
  console.log('[seed] cleaned old', removed, 'agent', agentId, 'rate', rate)
  console.log('[seed] target commission USDT', commissionUsdt, 'netProfit', netProfitUsdt)

  const baseId = 1786900000000000
  const created = []
  const today = new Date()
  const y = today.getFullYear()
  const m = today.getMonth()

  for (let i = 1; i <= TEAM_SIZE; i += 1) {
    const id = baseId + i
    const username = `${SEED_PREFIX}${String(i).padStart(3, '0')}`
    const invite = `M1836${String(i).padStart(3, '0')}`
    const uid = `23M${String.fromCharCode(65 + Math.floor((i - 1) / 100))}${String((i - 1) % 100).padStart(2, '0')}`
    const day = 1 + ((i - 1) % 13)
    const memberSince = `${y}-${pad(m + 1)}-${pad(day)}`
    const ts = `${memberSince} ${pad(10 + (i % 8))}:${pad(i % 60)}:00`

    let parentId = agentId
    let tier = 1
    if (i > TIER1 && i <= TIER1 + TIER2) {
      parentId = baseId + (1 + ((i - TIER1 - 1) % TIER1))
      tier = 2
    } else if (i > TIER1 + TIER2) {
      parentId = baseId + TIER1 + (1 + ((i - TIER1 - TIER2 - 1) % TIER2))
      tier = 3
    }

    const isActive = i <= 30
    const recharge = isActive ? round2(1100 + (i % 7) * 15) : round2(180 + (i % 40) * 4)
    const bet = round2(recharge * (isActive ? 0.95 : 0.82))
    const share = netProfitUsdt / TEAM_SIZE
    const maxLoss = Math.min(bet, recharge)
    const playerNet = round2(-Math.min(maxLoss, share * (bet / Math.max(recharge * 0.82, 0.01))))

    await execute(
      `INSERT INTO users (
        id, uid, username, password_hash, phone, vip_level, member_since,
        balance, game_balance, total_recharge, total_bet, invite_code, referrer_id, enabled
      ) VALUES (?, ?, ?, ?, ?, 0, ?, 0, 0, ?, ?, ?, ?, 1)`,
      [id, uid, username, passwordHash, `138${String(80000000 + i).slice(-8)}`, memberSince, recharge, bet, invite, parentId],
    )

    await execute(
      `INSERT INTO referrals (id, user_id, referrer_id, tier, username, phone, total_recharge, total_bet, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [baseId + 8000 + i, id, parentId, tier, username, '', recharge, bet, memberSince],
    )

    await execute(
      `INSERT INTO deposit_orders (
        id, user_id, amount_brl, gift_brl, pay_amount, pay_currency, pay_network, pay_address,
        status, created_at, expires_at, completed_at
      ) VALUES (?, ?, ?, 0, ?, 'CNY', 'TRC20', 'TSeed', 'completed', ?, 0, ?)`,
      [baseId + 90000 + i, id, recharge, round2(recharge * rate), ts, ts],
    )

    await execute(
      `INSERT INTO bets (id, user_id, game_name, bet_amount, net_amount, created_at)
       VALUES (?, ?, '合营演示局', ?, ?, ?)`,
      [baseId + 70000 + i, id, bet, playerNet, ts],
    )

    created.push({ id, username, tier, parentId, recharge, bet, playerNet })
  }

  // 把净输赢微调到目标：修正最后一笔 bets
  const sumRow = await queryOne(
    `SELECT ROUND(SUM(net_amount),2) AS player_net FROM bets WHERE user_id >= ? AND user_id <= ?`,
    [baseId + 1, baseId + TEAM_SIZE],
  )
  const playerNetNow = Number(sumRow?.player_net || 0)
  const wantPlayerNet = round2(-netProfitUsdt)
  const delta = round2(wantPlayerNet - playerNetNow)
  if (Math.abs(delta) >= 0.01) {
    await execute(
      'UPDATE bets SET net_amount = net_amount + ? WHERE id = ?',
      [delta, baseId + 70000 + TEAM_SIZE],
    )
  }

  const t1 = created.filter((x) => x.tier === 1).length
  const t2 = created.filter((x) => x.tier === 2).length
  const t3 = created.filter((x) => x.tier === 3).length
  console.log('[seed] created', created.length, `tier1=${t1} tier2=${t2} tier3=${t3}`)
  console.log('[seed] month', monthStamp(), 'now', nowSql())
  console.log('[seed] display est commission ≈ ¥', TARGET_CNY, `(${commissionUsdt} U × ${rate})`)
  console.log('[seed] done')
  process.exit(0)
}

main().catch((e) => {
  console.error('[seed] failed', e)
  process.exit(1)
})
