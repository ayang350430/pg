import { query, queryOne, execute } from '../../db.mjs'
import {
  parseI18nJson,
  normalizeI18nInput,
  primaryFromI18n,
  serializeI18n,
} from '../i18nContent.mjs'

// 映射促销
function rowToPromo(row) {
  if (!row) return null
  const contentI18n = parseI18nJson(row.content_i18n, row.content)
  return {
    moduleKey: row.module_key,
    title: row.title,
    bonusPercent: Number(row.bonus_percent),
    minDeposit: Number(row.min_deposit),
    content: primaryFromI18n(contentI18n, row.content || ''),
    contentI18n,
    enabled: !!row.enabled,
    updatedAt: row.updated_at,
  }
}

// 确保列存在
async function ensureColumn(table, column, ddl) {
  try {
    await query(`SELECT ${column} FROM ${table} LIMIT 1`)
  } catch {
    await execute(ddl)
  }
}

// 确保促销表结构
export async function ensurePromoSchema() {
  await ensureColumn(
    'promo_settings',
    'content_i18n',
    'ALTER TABLE promo_settings ADD COLUMN content_i18n JSON NULL',
  )
  await ensureColumn(
    'cms_contents',
    'content_i18n',
    'ALTER TABLE cms_contents ADD COLUMN content_i18n JSON NULL',
  )
  await migratePromoI18n()
  await migrateCmsI18n()
}

// 迁移促销I18n
async function migratePromoI18n() {
  const rows = await query('SELECT module_key, content, content_i18n FROM promo_settings')
  for (const row of rows) {
    if (row.content_i18n != null) continue
    await execute(
      'UPDATE promo_settings SET content_i18n = ? WHERE module_key = ?',
      [serializeI18n(parseI18nJson(null, row.content)), row.module_key],
    )
  }
}

// 迁移CMS I18n
async function migrateCmsI18n() {
  const rows = await query('SELECT type, content, content_i18n FROM cms_contents')
  for (const row of rows) {
    if (row.content_i18n != null) continue
    await execute(
      'UPDATE cms_contents SET content_i18n = ? WHERE type = ?',
      [serializeI18n(parseI18nJson(null, row.content)), row.type],
    )
  }
}

// 获取促销
export async function getPromo(moduleKey) {
  await ensurePromoSchema()
  const row = await queryOne('SELECT * FROM promo_settings WHERE module_key = ?', [moduleKey])
  return rowToPromo(row)
}

// 同步促销到CMS
async function syncPromoToCms(moduleKey, promo) {
  const cmsType = moduleKey === 'first_deposit' ? 2 : 3
  await execute(
    `INSERT INTO cms_contents (type, title, content, content_i18n) VALUES (?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE title = VALUES(title), content = VALUES(content), content_i18n = VALUES(content_i18n)`,
    [cmsType, promo.title, promo.content, serializeI18n(promo.contentI18n)],
  )
}

// 插入或更新促销
export async function upsertPromo(moduleKey, data) {
  await ensurePromoSchema()
  const existing = await getPromo(moduleKey)
  const contentI18n = normalizeI18nInput(
    data.contentI18n,
    data.content ?? existing?.content ?? '',
  )
  const content = primaryFromI18n(contentI18n, data.content ?? existing?.content ?? '')
  const payload = {
    title: data.title ?? existing?.title ?? '',
    bonusPercent: data.bonusPercent ?? existing?.bonusPercent ?? 0,
    minDeposit: data.minDeposit ?? existing?.minDeposit ?? 0,
    content,
    contentI18n,
    enabled: data.enabled !== undefined ? data.enabled : (existing?.enabled ?? true),
  }

  if (existing) {
    await execute(
      `UPDATE promo_settings SET title = ?, bonus_percent = ?, min_deposit = ?, content = ?, content_i18n = ?, enabled = ? WHERE module_key = ?`,
      [
        payload.title,
        payload.bonusPercent,
        payload.minDeposit,
        payload.content,
        serializeI18n(payload.contentI18n),
        payload.enabled ? 1 : 0,
        moduleKey,
      ],
    )
  } else {
    await execute(
      `INSERT INTO promo_settings (module_key, title, bonus_percent, min_deposit, content, content_i18n, enabled) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        moduleKey,
        payload.title,
        payload.bonusPercent,
        payload.minDeposit,
        payload.content,
        serializeI18n(payload.contentI18n),
        payload.enabled ? 1 : 0,
      ],
    )
  }
  const promo = await getPromo(moduleKey)
  if (moduleKey === 'first_deposit' || moduleKey === 'cashback') {
    await syncPromoToCms(moduleKey, promo)
  }
  return promo
}

// 列出充值礼包
export async function listRechargeGifts() {
  return query('SELECT id, money, gift FROM recharge_options ORDER BY money ASC')
}

// 创建充值礼包
export async function createRechargeGift(money, gift) {
  const amount = Number(money)
  const bonus = Number(gift)
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error('充值金额无效')
  }
  if (!Number.isFinite(bonus) || bonus < 0) {
    throw new Error('赠送金额无效')
  }
  const dup = await queryOne('SELECT id FROM recharge_options WHERE money = ?', [amount])
  if (dup) throw new Error('该充值档位已存在')
  const id = Date.now() % 1000000
  await execute('INSERT INTO recharge_options (id, money, gift) VALUES (?, ?, ?)', [id, amount, bonus])
  return queryOne('SELECT id, money, gift FROM recharge_options WHERE id = ?', [id])
}

// 更新充值礼包
export async function updateRechargeGift(id, money, gift) {
  const rowId = Number(id)
  const amount = Number(money)
  const bonus = Number(gift)
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error('充值金额无效')
  }
  if (!Number.isFinite(bonus) || bonus < 0) {
    throw new Error('赠送金额无效')
  }
  const existing = await queryOne('SELECT id FROM recharge_options WHERE id = ?', [rowId])
  if (!existing) throw new Error('档位不存在')
  const dup = await queryOne('SELECT id FROM recharge_options WHERE money = ? AND id != ?', [amount, rowId])
  if (dup) throw new Error('该充值档位已存在')
  await execute('UPDATE recharge_options SET money = ?, gift = ? WHERE id = ?', [amount, bonus, rowId])
  return queryOne('SELECT id, money, gift FROM recharge_options WHERE id = ?', [rowId])
}

// 删除充值礼包
export async function deleteRechargeGift(id) {
  const row = await queryOne('SELECT id FROM recharge_options WHERE id = ?', [Number(id)])
  if (!row) throw new Error('档位不存在')
  await execute('DELETE FROM recharge_options WHERE id = ?', [Number(id)])
  return { ok: true }
}
