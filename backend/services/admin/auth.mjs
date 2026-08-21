import crypto from 'node:crypto'
import bcrypt from 'bcryptjs'
import { query, queryOne, execute } from '../../db.mjs'
import { ADMIN_ROLES, ADMIN_MODULES, modulesForRole, allModuleKeys, sanitizeStaffPermissions, isCreatableStaffRole } from '../../constants/adminModules.mjs'

export function parseLinkedUserIdsInput(raw) {
  if (Array.isArray(raw)) {
    return [...new Set(raw.map((n) => Number(n)).filter((n) => Number.isFinite(n) && n > 0))]
  }
  const text = String(raw ?? '').trim()
  if (!text) return []
  return [...new Set(
    text.split(/[,，\s]+/)
      .map((part) => Number(part.trim()))
      .filter((n) => Number.isFinite(n) && n > 0),
  )]
}

function parseLinkedUserIdsFromRow(row) {
  if (row?.linked_user_ids != null && row.linked_user_ids !== '') {
    try {
      const parsed = typeof row.linked_user_ids === 'string'
        ? JSON.parse(row.linked_user_ids)
        : row.linked_user_ids
      if (Array.isArray(parsed)) {
        return [...new Set(parsed.map((n) => Number(n)).filter((n) => Number.isFinite(n) && n > 0))]
      }
    } catch {
      /* fall through */
    }
  }
  if (row?.linked_user_id) {
    return [Number(row.linked_user_id)]
  }
  return []
}

export async function ensureAdminStaffSchema() {
  try {
    await query('SELECT linked_user_ids FROM admin_users LIMIT 1')
  } catch {
    await execute('ALTER TABLE admin_users ADD COLUMN linked_user_ids JSON NULL AFTER linked_user_id')
  }
  // 扩展角色：客服 cs、开发人员 developer
  try {
    await execute(
      "ALTER TABLE admin_users MODIFY COLUMN role ENUM('admin','agent','cs','developer') NOT NULL DEFAULT 'agent'",
    )
  } catch (err) {
    console.warn('[admin-schema] role enum', err?.message || err)
  }
  const rows = await query(
    'SELECT id, linked_user_id, linked_user_ids FROM admin_users WHERE linked_user_id IS NOT NULL AND (linked_user_ids IS NULL OR linked_user_ids = \'[]\')',
  )
  for (const row of rows) {
    const ids = parseLinkedUserIdsFromRow(row)
    if (ids.length) {
      await execute('UPDATE admin_users SET linked_user_ids = ? WHERE id = ?', [JSON.stringify(ids), row.id])
    }
  }
}

// 映射管理员
function rowToAdmin(row) {
  if (!row) return null
  let permissions = row.permissions
  if (typeof permissions === 'string') {
    try { permissions = JSON.parse(permissions) } catch { permissions = [] }
  }
  const linkedUserIds = parseLinkedUserIdsFromRow(row)
  return {
    id: Number(row.id),
    username: row.username,
    role: row.role,
    permissions: permissions || [],
    linkedUserIds,
    linkedUserId: linkedUserIds[0] || null,
    enabled: row.enabled === undefined || row.enabled === null ? true : !!row.enabled,
    modules: modulesForRole(row.role, permissions || []),
  }
}

// 查找管理员 by ID
async function findStaffRowById(id) {
  const row = await queryOne('SELECT * FROM admin_users WHERE id = ?', [Number(id)])
  return rowToAdmin(row)
}

// 查找管理员 by 用户名
export async function findAdminByUsername(username) {
  const row = await queryOne('SELECT * FROM admin_users WHERE username = ? AND enabled = 1', [username])
  return rowToAdmin(row)
}

// 查找管理员 by ID
export async function findAdminById(id) {
  const row = await queryOne('SELECT * FROM admin_users WHERE id = ? AND enabled = 1', [id])
  return rowToAdmin(row)
}

// 列出管理员
export async function listStaff() {
  await ensureAdminStaffSchema()
  const rows = await query('SELECT * FROM admin_users ORDER BY id ASC')
  return rows.map(rowToAdmin)
}

function linkedIdsPayload(linkedUserIds, linkedUserId) {
  const ids = linkedUserIds !== undefined
    ? parseLinkedUserIdsInput(linkedUserIds)
    : (linkedUserId ? parseLinkedUserIdsInput([linkedUserId]) : [])
  return {
    ids,
    json: JSON.stringify(ids),
    primary: ids[0] || null,
  }
}

// 创建管理员
export async function createStaff({ username, password, role, permissions, linkedUserId, linkedUserIds }) {
  await ensureAdminStaffSchema()
  const roleKey = String(role || ADMIN_ROLES.AGENT)
  if (!isCreatableStaffRole(roleKey)) {
    throw new Error('无效身份')
  }
  const perms = sanitizeStaffPermissions(roleKey, permissions)
  const linked = linkedIdsPayload(roleKey === ADMIN_ROLES.AGENT ? linkedUserIds : '', linkedUserId)
  const id = Date.now()
  const passwordHash = await bcrypt.hash(password, 10)
  await execute(
    'INSERT INTO admin_users (id, username, password_hash, role, permissions, linked_user_id, linked_user_ids) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [id, username, passwordHash, roleKey, JSON.stringify(perms), linked.primary, linked.json],
  )
  return findAdminById(id)
}

// 更新管理员权限
export async function updateStaffPermissions(id, permissions) {
  const admin = await findStaffRowById(id)
  if (!admin) return null
  if (admin.role === ADMIN_ROLES.ADMIN) return admin
  const perms = sanitizeStaffPermissions(admin.role, permissions)
  await execute('UPDATE admin_users SET permissions = ? WHERE id = ?', [JSON.stringify(perms), id])
  return findStaffRowById(id)
}

// 更新管理员
export async function updateStaff(id, patch) {
  const admin = await findStaffRowById(id)
  if (!admin) return null
  if (admin.role === ADMIN_ROLES.ADMIN && patch.enabled === false) {
    return null
  }

  const fields = []
  const values = []
  if (patch.password) {
    fields.push('password_hash = ?')
    values.push(await bcrypt.hash(patch.password, 10))
  }
  if (patch.enabled !== undefined) {
    fields.push('enabled = ?')
    values.push(patch.enabled ? 1 : 0)
  }
  if (patch.role) {
    fields.push('role = ?')
    values.push(patch.role)
    if (patch.role === ADMIN_ROLES.ADMIN) {
      fields.push('permissions = ?')
      values.push(JSON.stringify(allModuleKeys()))
    } else if (patch.role === ADMIN_ROLES.CS) {
      fields.push('permissions = ?')
      values.push(JSON.stringify([ADMIN_MODULES.SUPPORT_CHAT]))
    }
  }
  if (patch.linkedUserIds !== undefined || patch.linkedUserId !== undefined) {
    const linked = linkedIdsPayload(patch.linkedUserIds, patch.linkedUserId)
    fields.push('linked_user_id = ?', 'linked_user_ids = ?')
    values.push(linked.primary, linked.json)
  }
  if (!fields.length) return findStaffRowById(id)
  values.push(Number(id))
  await execute(`UPDATE admin_users SET ${fields.join(', ')} WHERE id = ?`, values)

  if (patch.enabled === false || patch.password) {
    await execute('DELETE FROM admin_tokens WHERE admin_id = ?', [Number(id)])
  }
  return findStaffRowById(id)
}

// 删除管理员
export async function deleteStaff(id) {
  const admin = await findStaffRowById(id)
  if (!admin || admin.role === ADMIN_ROLES.ADMIN) return { ok: false, reason: 'protected' }
  await execute('DELETE FROM admin_users WHERE id = ?', [id])
  await execute('DELETE FROM admin_tokens WHERE admin_id = ?', [id])
  return { ok: true }
}

// 创建管理员令牌
export async function createAdminToken(adminId) {
  const token = crypto.randomBytes(24).toString('hex')
  await execute('INSERT INTO admin_tokens (token, admin_id, created_at) VALUES (?, ?, ?)', [token, adminId, Date.now()])
  return token
}

// 获取管理员ID by 令牌
export async function getAdminIdByToken(token) {
  if (!token) return null
  const row = await queryOne('SELECT admin_id FROM admin_tokens WHERE token = ?', [token])
  return row ? Number(row.admin_id) : null
}

// 撤销管理员令牌
export async function revokeAdminToken(token) {
  await execute('DELETE FROM admin_tokens WHERE token = ?', [token])
} 

// 登录管理员
export async function loginAdmin(username, password) {
  await ensureAdminStaffSchema()
  const row = await queryOne('SELECT * FROM admin_users WHERE username = ? AND enabled = 1', [username])
  if (!row || !(await bcrypt.compare(password, row.password_hash))) return null
  const admin = rowToAdmin(row)
  const token = await createAdminToken(admin.id)
  return { token, admin }
}

// 公开管理员
export function publicAdmin(admin) {
  return {
    id: admin.id,
    username: admin.username,
    role: admin.role,
    permissions: admin.permissions,
    linkedUserIds: admin.linkedUserIds || [],
    linkedUserId: admin.linkedUserId || null,
    modules: admin.modules,
    enabled: admin.enabled !== false,
  }
}
