import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { config } from '../config.mjs'
import { execute } from '../db.mjs'
import { runMainSchema, seedCatalog, seedUsers } from '../services/dbBootstrap.mjs'
import { seedAdminData } from './init-admin.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

const TABLES = [
  'wallet_log',
  'processed_txs',
  'transactions',
  'deposit_orders',
  'withdraw_orders',
  'auth_tokens',
  'rebates',
  'bets',
  'referrals',
  'users',
  'games',
  'providers',
  'vip_levels',
  'recharge_options',
  'activities',
  'notices',
  'cms_contents',
  'banners',
  'admin_tokens',
  'admin_users',
  'promo_settings',
  'site_settings',
]

async function truncateAll() {
  await execute('SET FOREIGN_KEY_CHECKS = 0')
  for (const table of TABLES) {
    await execute(`TRUNCATE TABLE ${table}`)
  }
  await execute('SET FOREIGN_KEY_CHECKS = 1')
}

async function main() {
  console.log('Creating database schema...')
  await runMainSchema()
  console.log('Seeding data...')
  await truncateAll()
  await seedCatalog()
  await seedUsers()
  await seedAdminData(execute)
  console.log(`MySQL ready: ${config.mysql.host}:${config.mysql.port}/${config.mysql.database}`)
  console.log('Demo account: demo / 123456')
  console.log('Admin: admin / admin123  |  Agent: agent / agent123')
  fs.writeFileSync(path.join(__dirname, '../.db-inited'), new Date().toISOString())
}

main().catch((err) => {
  console.error('Init failed:', err.message)
  process.exit(1)
})
