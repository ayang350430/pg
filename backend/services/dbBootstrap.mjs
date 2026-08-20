import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import mysql from 'mysql2/promise'
import bcrypt from 'bcryptjs'
import { config } from '../config.mjs'
import { query, queryOne, execute } from '../db.mjs'
import { runAdminSchema, seedAdminData } from '../scripts/init-admin.mjs'
import {
  providers,
  games,
  banners,
  activities,
  notices,
  cmsContents,
  vipLevels,
  rechargeOptions,
  rebates,
  bets,
  referrals,
} from '../scripts/seed-data.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

async function mysqlConn(extra = {}) {
  return mysql.createConnection({
    host: config.mysql.host,
    port: config.mysql.port,
    user: config.mysql.user,
    password: config.mysql.password,
    database: config.mysql.database,
    multipleStatements: true,
    ...extra,
  })
}

/** 执行主库建表 SQL（不含 CREATE DATABASE，适配宝塔已建好的库） */
export async function runMainSchema() {
  const schemaPath = path.join(__dirname, '../sql/schema.sql')
  let sql = fs.readFileSync(schemaPath, 'utf8')
  sql = sql
    .replace(/CREATE DATABASE IF NOT EXISTS[\s\S]*?;/i, '')
    .replace(/USE\s+\w+\s*;/i, '')
    .trim()

  const conn = await mysqlConn()
  await conn.query(sql)
  await runAdminSchema(conn)
  await conn.end()
}

async function tableExists(tableName) {
  const row = await queryOne(
    `SELECT COUNT(*) AS c FROM information_schema.tables
     WHERE table_schema = DATABASE() AND table_name = ?`,
    [tableName],
  )
  return Number(row?.c) > 0
}

/** 启动时自动建表（库需已在宝塔/phpMyAdmin 中创建） */
export async function ensureTables() {
  const hasUsers = await tableExists('users')
  if (hasUsers) {
    const conn = await mysqlConn()
    await runAdminSchema(conn)
    await conn.end()
    return false
  }

  console.log('[db] 检测到空库，正在自动建表…')
  await runMainSchema()
  console.log('[db] 数据表已创建')
  return true
}

export async function seedCatalog() {
  for (const p of providers) {
    await execute('INSERT INTO providers (id, label, color) VALUES (?, ?, ?)', [p.id, p.label, p.color])
  }
  for (const g of games) {
    await execute(
      'INSERT INTO games (id, name, name_pt, provider, category, color, hot, image) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      [g.id, g.name, g.namePt || '', g.provider, g.category, g.color, g.hot ? 1 : 0, g.image || ''],
    )
  }
  for (const b of banners) {
    await execute(
      `INSERT INTO banners (id, type, title, subtitle, image, title_i18n, subtitle_i18n, image_i18n)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        b.id,
        b.type,
        b.title,
        b.subtitle,
        b.image || '',
        JSON.stringify(b.titleI18n || { 'pt-BR': b.title }),
        JSON.stringify(b.subtitleI18n || { 'pt-BR': b.subtitle }),
        JSON.stringify(b.imageI18n || { 'pt-BR': b.image || '' }),
      ],
    )
  }
  for (const a of activities) {
    await execute(
      `INSERT INTO activities (
        id, title, stub, image, content, title_i18n, stub_i18n, content_i18n
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        a.id,
        a.title,
        a.stub,
        a.image,
        a.content,
        JSON.stringify(a.titleI18n || { 'pt-BR': a.title }),
        JSON.stringify(a.stubI18n || { 'pt-BR': a.stub }),
        JSON.stringify(a.contentI18n || { 'pt-BR': a.content }),
      ],
    )
  }
  for (const n of notices) {
    await execute(
      'INSERT INTO notices (id, title, content, created_at) VALUES (?, ?, ?, ?)',
      [n.id, n.title, n.content, n.createdAt],
    )
  }
  for (const c of cmsContents) {
    await execute(
      'INSERT INTO cms_contents (type, title, content) VALUES (?, ?, ?)',
      [c.type, c.title, c.content],
    )
  }
  for (const v of vipLevels) {
    await execute(
      `INSERT INTO vip_levels (
        level, name, upgrade_bonus, single_withdraw, day_withdraw, day_withdraw_count,
        daily_withdraw_limit, withdraw_fee, total_recharge, total_bet
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        v.level, v.name, v.upgradeBonus, v.singleWithdraw, v.dayWithdraw,
        v.dayWithdrawCount, v.dailyWithdrawLimit, v.withdrawFee, v.totalRecharge, v.totalBet,
      ],
    )
  }
  for (const r of rechargeOptions) {
    await execute('INSERT INTO recharge_options (id, money, gift) VALUES (?, ?, ?)', [r.id, r.money, r.gift])
  }
}

export async function seedUsers() {
  const passwordHash = await bcrypt.hash('123456', 10)
  await execute(
    `INSERT INTO users (
      id, uid, username, password_hash, phone, vip_level, member_since,
      balance, game_balance, total_recharge, total_bet, invite_code,
      pix_bound, payer_cpf, payer_email, payer_first_name, payer_last_name,
      payer_phone, pix_key, pix_type, usdt_address, usdt_bound, upgrade_bonus_claimed
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      1, '19XK42', 'demo', passwordHash, '+55 11 99999-0000', 1, '2026-01-15',
      1288.5, 500, 800, 3500, 'DEMO001',
      1, '12345678901', 'demo@pgbaxi.com', 'Demo', 'User',
      '+5511999990000', '12345678901', 'cpf', 'TDemoUserUsdtWithdrawAddress123456', 1,
      JSON.stringify([0, 1]),
    ],
  )

  for (const r of rebates) {
    await execute(
      'INSERT INTO rebates (id, user_id, money, memo, created_at) VALUES (?, ?, ?, ?, ?)',
      [r.id, r.userId, r.money, r.memo, r.createdAt],
    )
  }
  for (const b of bets) {
    await execute(
      'INSERT INTO bets (id, user_id, game_name, bet_amount, net_amount, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      [b.id, b.userId, b.gameName, b.betAmount, b.netAmount, b.createdAt],
    )
  }
  for (const r of referrals) {
    await execute(
      `INSERT INTO referrals (id, user_id, referrer_id, tier, username, phone, total_recharge, total_bet, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [r.id, r.userId, r.referrerId, r.tier, r.username, r.phone, r.totalRecharge, r.totalBet, r.createdAt],
    )
  }

  await execute(
    `INSERT INTO transactions (id, user_id, type, amount, status, created_at) VALUES
     (1, 1, 'deposit', 100, 'completed', '2026-06-28 14:30'),
     (2, 1, 'withdraw', 50, 'completed', '2026-06-27 10:15')`,
  )
}

/** 空库时写入演示数据（不覆盖已有数据） */
export async function seedIfEmpty() {
  const gameRow = await queryOne('SELECT COUNT(*) AS c FROM games').catch(() => null)
  if (gameRow && Number(gameRow.c) > 0) return false

  console.log('[db] 正在写入初始演示数据…')
  await seedCatalog()
  await seedUsers()

  const adminRow = await queryOne('SELECT COUNT(*) AS c FROM admin_users').catch(() => ({ c: 0 }))
  if (!adminRow || Number(adminRow.c) === 0) {
    await seedAdminData(execute)
  }

  console.log('[db] 初始数据就绪 demo/123456  admin/admin123')
  return true
}
