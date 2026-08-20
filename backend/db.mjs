import mysql from 'mysql2/promise'
import { config } from './config.mjs'

// 数据库连接池
let pool = null

// 获取数据库连接池
export function getPool() {
  if (!pool) {
    pool = mysql.createPool({
      host: config.mysql.host,
      port: config.mysql.port,
      user: config.mysql.user,
      password: config.mysql.password,
      database: config.mysql.database,
      waitForConnections: true,
      connectionLimit: 10,
      connectTimeout: 15000,
      timezone: '+00:00',
    })
  }
  return pool
}

// 查询数据库
export async function query(sql, params = []) {
  const [rows] = await getPool().execute(sql, params)
  return rows
}

// 查询单条数据
export async function queryOne(sql, params = []) {
  const rows = await query(sql, params)
  return rows[0] || null
}

// 执行SQL语句
export async function execute(sql, params = []) {
  const [result] = await getPool().execute(sql, params)
  return result
}

/** 在单连接事务中执行（自动 commit/rollback） */
export async function withTransaction(fn) {
  const conn = await getPool().getConnection()
  try {
    await conn.beginTransaction()
    const result = await fn(conn)
    await conn.commit()
    return result
  } catch (err) {
    await conn.rollback()
    throw err
  } finally {
    conn.release()
  }
}

/** 事务内查询 */
export async function queryConn(conn, sql, params = []) {
  const [rows] = await conn.execute(sql, params)
  return rows
}

/** 事务内查询单条 */
export async function queryOneConn(conn, sql, params = []) {
  const rows = await queryConn(conn, sql, params)
  return rows[0] || null
}

// 测试数据库连接
export async function pingDb() {
  await query('SELECT 1')
}
