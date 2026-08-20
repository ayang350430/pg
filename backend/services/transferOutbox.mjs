/**
 * 星汇划转 outbox：先落库再调上游，避免进程中断导致丢钱/胀钱。
 * status: pending → upstream_ok | failed → credited（本地已入账/已扣款）
 */
import { execute, query, queryOne } from '../db.mjs'

export async function ensureTransferOutboxSchema() {
  await execute(`
    CREATE TABLE IF NOT EXISTS game_transfer_outbox (
      id BIGINT PRIMARY KEY AUTO_INCREMENT,
      transfer_no VARCHAR(64) NOT NULL,
      user_id BIGINT NOT NULL,
      username VARCHAR(64) NOT NULL DEFAULT '',
      api_code VARCHAR(32) NOT NULL DEFAULT '',
      direction VARCHAR(16) NOT NULL COMMENT 'deposit|withdraw',
      amount_cents BIGINT NOT NULL,
      status VARCHAR(16) NOT NULL DEFAULT 'pending',
      error_msg VARCHAR(200) DEFAULT '',
      create_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      update_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      UNIQUE KEY uk_transfer_no (transfer_no),
      KEY idx_status (status),
      KEY idx_user_status (user_id, status)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `)
}

function moneyToCents(amount) {
  return Math.round(Number(amount) * 100)
}

export async function beginTransferOutbox({
  transferNo,
  userId,
  username = '',
  apiCode = '',
  direction,
  amount,
}) {
  const cents = moneyToCents(amount)
  if (!transferNo || !userId || cents < 1) return null
  if (direction !== 'deposit' && direction !== 'withdraw') return null
  try {
    await execute(
      `INSERT INTO game_transfer_outbox
        (transfer_no, user_id, username, api_code, direction, amount_cents, status)
       VALUES (?, ?, ?, ?, ?, ?, 'pending')`,
      [String(transferNo).slice(0, 64), userId, String(username).slice(0, 64), String(apiCode).slice(0, 32), direction, cents],
    )
  } catch (err) {
    // 同单号重试视为已登记
    if (!/duplicate|unique/i.test(err?.message || '')) throw err
  }
  return transferNo
}

export async function markTransferUpstream(transferNo, ok, errorMsg = '', options = {}) {
  if (!transferNo) return
  // skipCredit 结算路径：上游成功后直接标 credited，避免 orphan 补入与本局结算双计入账
  const status = ok && options.credited ? 'credited' : ok ? 'upstream_ok' : 'failed'
  await execute(
    `UPDATE game_transfer_outbox
     SET status = ?, error_msg = ?, update_time = CURRENT_TIMESTAMP
     WHERE transfer_no = ? AND status IN ('pending', 'upstream_ok', 'failed', 'credited')`,
    [status, String(errorMsg || '').slice(0, 200), transferNo],
  )
}

export async function markTransferCredited(transferNo) {
  if (!transferNo) return
  await execute(
    `UPDATE game_transfer_outbox
     SET status = 'credited', update_time = CURRENT_TIMESTAMP
     WHERE transfer_no = ? AND status IN ('pending', 'upstream_ok', 'credited')`,
    [transferNo],
  )
}

/** 上游已成功、本地尚未入账的提回单（防丢钱） */
export async function listUncreditedWithdraws(limit = 50) {
  // mysql2 prepare 不支持 LIMIT ?，会报 Incorrect arguments to mysqld_stmt_execute
  const lim = Math.min(200, Math.max(1, Number(limit) || 50))
  return query(
    `SELECT transfer_no AS transferNo, user_id AS userId, username, api_code AS apiCode,
            amount_cents AS amountCents, status
     FROM game_transfer_outbox
     WHERE direction = 'withdraw' AND status = 'upstream_ok'
     ORDER BY id ASC
     LIMIT ${lim}`,
  )
}

/** 上游已成功、本地尚未扣款落账的转入单（防胀钱：需扣本地或扫回上游） */
export async function listUnfinishedDeposits(limit = 50) {
  const lim = Math.min(200, Math.max(1, Number(limit) || 50))
  return query(
    `SELECT transfer_no AS transferNo, user_id AS userId, username, api_code AS apiCode,
            amount_cents AS amountCents, status
     FROM game_transfer_outbox
     WHERE direction = 'deposit' AND status = 'upstream_ok'
     ORDER BY id ASC
     LIMIT ${lim}`,
  )
}

export async function getTransferOutbox(transferNo) {
  return queryOne(
    `SELECT transfer_no AS transferNo, user_id AS userId, direction, amount_cents AS amountCents, status
     FROM game_transfer_outbox WHERE transfer_no = ? LIMIT 1`,
    [transferNo],
  )
}
