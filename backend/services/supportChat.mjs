import { execute, query, queryOne } from '../db.mjs'

let schemaReady = false

export async function ensureSupportChatSchema() {
  if (schemaReady) return
  await execute(`
    CREATE TABLE IF NOT EXISTS support_sessions (
      id BIGINT PRIMARY KEY,
      user_id BIGINT NOT NULL,
      username VARCHAR(64) NOT NULL DEFAULT '',
      status VARCHAR(16) NOT NULL DEFAULT 'open',
      assigned_admin_id BIGINT NULL,
      assigned_admin_name VARCHAR(64) NOT NULL DEFAULT '',
      last_message_at DATETIME NULL,
      closed_at DATETIME NULL,
      snapshot_json MEDIUMTEXT NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      KEY idx_support_sessions_user_status (user_id, status),
      KEY idx_support_sessions_status_last (status, last_message_at),
      KEY idx_support_sessions_assigned (assigned_admin_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `)
  await execute(`
    CREATE TABLE IF NOT EXISTS support_messages (
      id BIGINT PRIMARY KEY AUTO_INCREMENT,
      session_id BIGINT NOT NULL,
      sender_type VARCHAR(16) NOT NULL,
      sender_id BIGINT NULL,
      sender_name VARCHAR(64) NOT NULL DEFAULT '',
      content TEXT NOT NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      KEY idx_support_messages_session (session_id, id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `)
  schemaReady = true
}

function moneyTime(d) {
  if (!d) return null
  return new Date(d).toISOString()
}

function rowSession(row) {
  if (!row) return null
  return {
    id: Number(row.id),
    userId: Number(row.user_id),
    username: row.username || '',
    status: row.status || 'open',
    assignedAdminId: row.assigned_admin_id ? Number(row.assigned_admin_id) : null,
    assignedAdminName: row.assigned_admin_name || '',
    lastMessageAt: moneyTime(row.last_message_at),
    closedAt: moneyTime(row.closed_at),
    hasSnapshot: !!(row.snapshot_json && String(row.snapshot_json).length > 2),
    createdAt: moneyTime(row.created_at),
    updatedAt: moneyTime(row.updated_at),
  }
}

function rowMessage(row) {
  if (!row) return null
  return {
    id: Number(row.id),
    sessionId: Number(row.session_id),
    senderType: row.sender_type,
    senderId: row.sender_id != null ? Number(row.sender_id) : null,
    senderName: row.sender_name || '',
    content: row.content || '',
    createdAt: moneyTime(row.created_at),
  }
}

async function loadMessages(sessionId, { afterId = 0, limit = 200 } = {}) {
  // mysql2 prepare 不支持 LIMIT ?，会报 Incorrect arguments to mysqli_stmt_execute
  const lim = Math.min(500, Math.max(1, Number(limit) || 200))
  const rows = await query(
    `SELECT * FROM support_messages
     WHERE session_id = ? AND id > ?
     ORDER BY id ASC
     LIMIT ${lim}`,
    [Number(sessionId), Number(afterId) || 0],
  )
  return rows.map(rowMessage)
}

async function buildSnapshot(sessionId) {
  const session = await queryOne('SELECT * FROM support_sessions WHERE id = ?', [Number(sessionId)])
  if (!session) return null
  const messages = await loadMessages(sessionId, { afterId: 0, limit: 2000 })
  return {
    session: rowSession(session),
    messages,
    capturedAt: new Date().toISOString(),
  }
}

export async function getOrCreateUserSession(user) {
  await ensureSupportChatSchema()
  const open = await queryOne(
    `SELECT * FROM support_sessions
     WHERE user_id = ? AND status = 'open'
     ORDER BY id DESC LIMIT 1`,
    [user.id],
  )
  if (open) return rowSession(open)

  const id = Date.now()
  const username = String(user.username || '').slice(0, 64)
  await execute(
    `INSERT INTO support_sessions
      (id, user_id, username, status, last_message_at)
     VALUES (?, ?, ?, 'open', NOW())`,
    [id, user.id, username],
  )
  await execute(
    `INSERT INTO support_messages
      (session_id, sender_type, sender_id, sender_name, content)
     VALUES (?, 'system', NULL, '系统', ?)`,
    [id, '已接入在线客服，请描述您的问题，客服会尽快回复。'],
  )
  const row = await queryOne('SELECT * FROM support_sessions WHERE id = ?', [id])
  return rowSession(row)
}

export async function getUserOpenSession(userId) {
  await ensureSupportChatSchema()
  const open = await queryOne(
    `SELECT * FROM support_sessions
     WHERE user_id = ? AND status = 'open'
     ORDER BY id DESC LIMIT 1`,
    [Number(userId)],
  )
  return rowSession(open)
}

export async function listUserSessions(userId, { limit = 20 } = {}) {
  await ensureSupportChatSchema()
  const lim = Math.min(50, Math.max(1, Number(limit) || 20))
  const rows = await query(
    `SELECT * FROM support_sessions
     WHERE user_id = ?
     ORDER BY id DESC
     LIMIT ${lim}`,
    [Number(userId)],
  )
  return rows.map(rowSession)
}

export async function getSessionById(sessionId) {
  await ensureSupportChatSchema()
  const row = await queryOne('SELECT * FROM support_sessions WHERE id = ?', [Number(sessionId)])
  return rowSession(row)
}

export async function listAdminSessions({ status = 'open', limit = 50, offset = 0 } = {}) {
  await ensureSupportChatSchema()
  const st = String(status || 'open')
  const lim = Math.min(100, Math.max(1, Number(limit) || 50))
  const off = Math.max(0, Number(offset) || 0)
  let rows
  if (st === 'all') {
    rows = await query(
      `SELECT * FROM support_sessions
       ORDER BY COALESCE(last_message_at, created_at) DESC
       LIMIT ${lim} OFFSET ${off}`,
    )
  } else {
    rows = await query(
      `SELECT * FROM support_sessions
       WHERE status = ?
       ORDER BY COALESCE(last_message_at, created_at) DESC
       LIMIT ${lim} OFFSET ${off}`,
      [st],
    )
  }
  return rows.map(rowSession)
}

export async function getSessionMessages(sessionId, { afterId = 0, limit = 200 } = {}) {
  await ensureSupportChatSchema()
  return loadMessages(sessionId, { afterId, limit })
}

export async function postUserMessage(sessionId, user, content) {
  await ensureSupportChatSchema()
  const text = String(content || '').trim().slice(0, 2000)
  if (!text) return { ok: false, message: '消息不能为空' }
  const session = await queryOne('SELECT * FROM support_sessions WHERE id = ?', [Number(sessionId)])
  if (!session) return { ok: false, message: '会话不存在' }
  if (Number(session.user_id) !== Number(user.id)) return { ok: false, message: '无权操作该会话' }
  if (session.status !== 'open') return { ok: false, message: '会话已结束，请重新发起咨询' }

  await execute(
    `INSERT INTO support_messages
      (session_id, sender_type, sender_id, sender_name, content)
     VALUES (?, 'user', ?, ?, ?)`,
    [Number(session.id), Number(user.id), String(user.username || '').slice(0, 64), text],
  )
  await execute(
    `UPDATE support_sessions SET last_message_at = NOW(), updated_at = NOW() WHERE id = ?`,
    [Number(session.id)],
  )
  const msg = await queryOne(
    `SELECT * FROM support_messages WHERE session_id = ? ORDER BY id DESC LIMIT 1`,
    [Number(session.id)],
  )
  return {
    ok: true,
    message: rowMessage(msg),
    session: rowSession(await queryOne('SELECT * FROM support_sessions WHERE id = ?', [Number(session.id)])),
  }
}

export async function postAgentMessage(sessionId, admin, content) {
  await ensureSupportChatSchema()
  const text = String(content || '').trim().slice(0, 2000)
  if (!text) return { ok: false, message: '消息不能为空' }
  const session = await queryOne('SELECT * FROM support_sessions WHERE id = ?', [Number(sessionId)])
  if (!session) return { ok: false, message: '会话不存在' }
  if (session.status !== 'open') return { ok: false, message: '会话已结束' }

  await execute(
    `INSERT INTO support_messages
      (session_id, sender_type, sender_id, sender_name, content)
     VALUES (?, 'agent', ?, ?, ?)`,
    [session.id, admin.id, String(admin.username || '客服').slice(0, 64), text],
  )

  const assignId = session.assigned_admin_id || admin.id
  const assignName = session.assigned_admin_name || String(admin.username || '').slice(0, 64)
  await execute(
    `UPDATE support_sessions
     SET last_message_at = NOW(),
         updated_at = NOW(),
         assigned_admin_id = ?,
         assigned_admin_name = ?
     WHERE id = ?`,
    [assignId, assignName, session.id],
  )

  const msg = await queryOne(
    `SELECT * FROM support_messages WHERE session_id = ? ORDER BY id DESC LIMIT 1`,
    [session.id],
  )
  return {
    ok: true,
    message: rowMessage(msg),
    session: rowSession(await queryOne('SELECT * FROM support_sessions WHERE id = ?', [session.id])),
  }
}

export async function closeSession(sessionId, admin) {
  await ensureSupportChatSchema()
  const session = await queryOne('SELECT * FROM support_sessions WHERE id = ?', [Number(sessionId)])
  if (!session) return { ok: false, message: '会话不存在' }
  if (session.status === 'closed' && session.snapshot_json) {
    return { ok: true, session: rowSession(session), alreadyClosed: true }
  }

  await execute(
    `INSERT INTO support_messages
      (session_id, sender_type, sender_id, sender_name, content)
     VALUES (?, 'system', ?, ?, ?)`,
    [
      session.id,
      admin?.id || null,
      String(admin?.username || '系统').slice(0, 64),
      '客服已结束本次会话。如需继续请重新发起在线咨询。',
    ],
  )

  const snapshot = await buildSnapshot(session.id)
  await execute(
    `UPDATE support_sessions
     SET status = 'closed',
         closed_at = NOW(),
         updated_at = NOW(),
         snapshot_json = ?,
         assigned_admin_id = COALESCE(assigned_admin_id, ?),
         assigned_admin_name = IF(assigned_admin_name = '' OR assigned_admin_name IS NULL, ?, assigned_admin_name)
     WHERE id = ?`,
    [
      JSON.stringify(snapshot),
      admin?.id || null,
      String(admin?.username || '').slice(0, 64),
      session.id,
    ],
  )

  const fresh = await queryOne('SELECT * FROM support_sessions WHERE id = ?', [session.id])
  return { ok: true, session: rowSession(fresh), snapshot }
}

export async function getSessionSnapshot(sessionId) {
  await ensureSupportChatSchema()
  const session = await queryOne('SELECT * FROM support_sessions WHERE id = ?', [Number(sessionId)])
  if (!session) return { ok: false, message: '会话不存在' }
  if (session.snapshot_json) {
    try {
      const parsed = typeof session.snapshot_json === 'string'
        ? JSON.parse(session.snapshot_json)
        : session.snapshot_json
      return { ok: true, snapshot: parsed, session: rowSession(session) }
    } catch {
      /* rebuild */
    }
  }
  const snapshot = await buildSnapshot(session.id)
  return { ok: true, snapshot, session: rowSession(session) }
}

/** 客服聊天留存天数 */
export const SUPPORT_CHAT_RETENTION_DAYS = 7

/**
 * 清理超过留存期的会话与消息（按活动时间：closed_at / last_message_at / created_at）
 */
export async function purgeOldSupportChats(days = SUPPORT_CHAT_RETENTION_DAYS) {
  await ensureSupportChatSchema()
  const retainDays = Math.max(1, Math.min(365, Number(days) || SUPPORT_CHAT_RETENTION_DAYS))
  const old = await query(
    `SELECT id FROM support_sessions
     WHERE COALESCE(closed_at, last_message_at, created_at) < (NOW() - INTERVAL ${retainDays} DAY)`,
  )
  if (!old.length) return { deletedSessions: 0, deletedMessages: 0 }

  const ids = old.map((r) => Number(r.id)).filter((n) => Number.isFinite(n) && n > 0)
  if (!ids.length) return { deletedSessions: 0, deletedMessages: 0 }

  const placeholders = ids.map(() => '?').join(',')
  const msgRes = await execute(
    `DELETE FROM support_messages WHERE session_id IN (${placeholders})`,
    ids,
  )
  const sessRes = await execute(
    `DELETE FROM support_sessions WHERE id IN (${placeholders})`,
    ids,
  )
  return {
    deletedSessions: Number(sessRes?.affectedRows) || ids.length,
    deletedMessages: Number(msgRes?.affectedRows) || 0,
  }
}

let cleanupTimer = null
let cleanupRunning = false

export function startSupportChatCleanupWorker({
  intervalMs = 60 * 60 * 1000,
  days = SUPPORT_CHAT_RETENTION_DAYS,
} = {}) {
  if (cleanupTimer) return
  const run = async () => {
    if (cleanupRunning) return
    cleanupRunning = true
    try {
      const result = await purgeOldSupportChats(days)
      if (result.deletedSessions > 0) {
        console.log(
          `[support-chat] purged ${result.deletedSessions} sessions, ${result.deletedMessages} messages (>${days}d)`,
        )
      }
    } catch (err) {
      console.warn('[support-chat] cleanup failed:', err?.message || err)
    } finally {
      cleanupRunning = false
    }
  }
  // 启动稍后跑一次，之后按间隔
  setTimeout(run, 15_000)
  cleanupTimer = setInterval(run, Math.max(60_000, Number(intervalMs) || 3_600_000))
  if (typeof cleanupTimer.unref === 'function') cleanupTimer.unref()
}
