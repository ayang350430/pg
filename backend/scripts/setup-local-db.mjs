/**
 * 在本机 MySQL 创建与宝塔一致的库和用户（pg_baxi / 密码见 .env）
 * 用法: npm run setup:local-db
 * 可选环境变量 MYSQL_ROOT_PASSWORD（root 有密码时填写）
 */
import mysql from 'mysql2/promise'
import { config } from '../config.mjs'

const DB = config.mysql.database
const USER = config.mysql.user
const PASS = config.mysql.password
const ROOT_PASS = process.env.MYSQL_ROOT_PASSWORD || ''

async function main() {
  const conn = await mysql.createConnection({
    host: config.mysql.host,
    port: config.mysql.port,
    user: 'root',
    password: ROOT_PASS,
    multipleStatements: true,
  })

  await conn.query(
    `CREATE DATABASE IF NOT EXISTS \`${DB}\` DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`,
  )
  await conn.query(`DROP USER IF EXISTS '${USER}'@'localhost'`)
  await conn.query(`DROP USER IF EXISTS '${USER}'@'127.0.0.1'`)
  await conn.query(
    `CREATE USER '${USER}'@'localhost' IDENTIFIED BY ?`,
    [PASS],
  )
  await conn.query(
    `CREATE USER '${USER}'@'127.0.0.1' IDENTIFIED BY ?`,
    [PASS],
  )
  await conn.query(
    `GRANT ALL PRIVILEGES ON \`${DB}\`.* TO '${USER}'@'localhost'`,
  )
  await conn.query(
    `GRANT ALL PRIVILEGES ON \`${DB}\`.* TO '${USER}'@'127.0.0.1'`,
  )
  await conn.query('FLUSH PRIVILEGES')
  await conn.end()

  console.log(`本机 MySQL 已就绪:`)
  console.log(`  数据库: ${DB}`)
  console.log(`  用户:   ${USER}`)
  console.log(`  密码:   ${PASS}`)
  console.log(`  主机:   ${config.mysql.host}:${config.mysql.port}`)
  console.log(`\n接下来执行: npm start  （将自动建表）`)
}

main().catch((err) => {
  console.error('创建本机数据库失败:', err.message)
  console.error('请确认本机 MySQL 已启动，且 root 密码正确（可设 MYSQL_ROOT_PASSWORD=xxx）')
  process.exit(1)
})
