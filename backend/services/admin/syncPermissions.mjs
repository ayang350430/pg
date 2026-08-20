import { query, execute } from '../../db.mjs'
import { ADMIN_ROLES, allModuleKeys } from '../../constants/adminModules.mjs'

/** 代理账号至少需具备的团队查看模块 */
const REQUIRED_AGENT_MODULES = ['team']

/** 合并新增模块到已有账号，避免升级后侧栏缺项 */
export async function syncAdminPermissions() {
  const rows = await query('SELECT id, role, permissions FROM admin_users')
  const allKeys = allModuleKeys()

  for (const row of rows) {
    if (row.role === ADMIN_ROLES.ADMIN) {
      await execute('UPDATE admin_users SET permissions = ? WHERE id = ?', [
        JSON.stringify(allKeys),
        row.id,
      ])
      continue
    }

    let perms = row.permissions
    if (typeof perms === 'string') {
      try { perms = JSON.parse(perms) } catch { perms = [] }
    }
    if (!Array.isArray(perms)) perms = []

    const merged = [...new Set([...perms, ...REQUIRED_AGENT_MODULES])]
      .filter((k) => allKeys.includes(k) && k !== 'permissions')

    await execute('UPDATE admin_users SET permissions = ? WHERE id = ?', [
      JSON.stringify(merged),
      row.id,
    ])
  }
}
