import crypto from 'node:crypto'
import { execute, queryOne } from '../db.mjs'

// 创建token
export async function createToken(userId) {
  const token = crypto.randomBytes(24).toString('hex')
  await execute(
    'INSERT INTO auth_tokens (token, user_id, created_at) VALUES (?, ?, ?)',
    [token, userId, Date.now()],
  )
  return token
}

// 获取用户ID by token
export async function getUserIdByToken(token) {
  if (!token) return null
  const row = await queryOne('SELECT user_id FROM auth_tokens WHERE token = ?', [token])
  return row ? Number(row.user_id) : null
}

// 撤销token
export async function revokeToken(token) {
  await execute('DELETE FROM auth_tokens WHERE token = ?', [token])
}

export async function revokeAllUserTokens(userId) {
  await execute('DELETE FROM auth_tokens WHERE user_id = ?', [userId])
}
