import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import mysql from 'mysql2/promise'
import bcrypt from 'bcryptjs'
import { config } from '../config.mjs'
import { allModuleKeys } from '../constants/adminModules.mjs'
import { ensureLocaleSettings } from '../services/localeSettings.mjs'
import { ensureSupportSettings } from '../services/supportSettings.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

export async function runAdminSchema(conn) {
  const sql = fs.readFileSync(path.join(__dirname, '../sql/admin-schema.sql'), 'utf8')
  await conn.query(sql)
  const [cols] = await conn.query(
    `SELECT COUNT(*) AS c FROM information_schema.columns
     WHERE table_schema = DATABASE() AND table_name = 'admin_users' AND column_name = 'linked_user_id'`,
  )
  if (Number(cols[0]?.c) === 0) {
    await conn.query('ALTER TABLE admin_users ADD COLUMN linked_user_id BIGINT NULL AFTER permissions')
  }
  const [cols2] = await conn.query(
    `SELECT COUNT(*) AS c FROM information_schema.columns
     WHERE table_schema = DATABASE() AND table_name = 'admin_users' AND column_name = 'linked_user_ids'`,
  )
  if (Number(cols2[0]?.c) === 0) {
    await conn.query('ALTER TABLE admin_users ADD COLUMN linked_user_ids JSON NULL AFTER linked_user_id')
  }
}

export async function seedAdminData(execute) {
  const adminHash = await bcrypt.hash('admin123', 10)
  const agentHash = await bcrypt.hash('agent123', 10)
  const allPerms = JSON.stringify(allModuleKeys())
  const agentPerms = JSON.stringify(['team'])

  await execute('DELETE FROM admin_tokens')
  await execute('DELETE FROM admin_users')
  await execute(
    'INSERT INTO admin_users (id, username, password_hash, role, permissions, linked_user_id) VALUES (?, ?, ?, ?, ?, ?)',
    [1, 'admin', adminHash, 'admin', allPerms, null],
  )
  await execute(
    'INSERT INTO admin_users (id, username, password_hash, role, permissions, linked_user_id) VALUES (?, ?, ?, ?, ?, ?)',
    [2, 'agent', agentHash, 'agent', agentPerms, 1],
  )

  await execute('DELETE FROM promo_settings')
  await execute(
    `INSERT INTO promo_settings (module_key, title, bonus_percent, min_deposit, content, enabled) VALUES
     ('first_deposit', 'First Deposit +20%', 20, 30, '<p>First deposit bonus up to 20%. Min deposit R$ 30.</p>', 1),
     ('cashback', 'Recharge Cashback +10%', 10, 100, '<p>Get 10% cashback on every recharge above R$ 100.</p>', 1)`,
  )
}

export async function ensureAdminTables() {
  const conn = await mysql.createConnection({
    host: config.mysql.host,
    port: config.mysql.port,
    user: config.mysql.user,
    password: config.mysql.password,
    database: config.mysql.database,
    multipleStatements: true,
  })
  await runAdminSchema(conn)
  await conn.end()
}

async function main() {
  const { execute, getPool } = await import('../db.mjs')
  getPool()
  await ensureAdminTables()
  await seedAdminData(execute)
  await ensureLocaleSettings()
  await ensureSupportSettings()
  console.log('Admin tables ready')
  console.log('Admin: admin / admin123')
  console.log('Agent: agent / agent123')
}

const isMain = process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url
if (isMain) {
  main().catch((err) => {
    console.error(err.message)
    process.exit(1)
  })
}
