import { query, queryOne, execute } from '../../db.mjs'
import {
  parseI18nJson,
  normalizeI18nInput,
  primaryFromI18n,
  serializeI18n,
} from '../i18nContent.mjs'

// 映射活动
function mapActivity(row) {
  if (!row) return row
  const titleI18n = parseI18nJson(row.title_i18n, row.title)
  const stubI18n = parseI18nJson(row.stub_i18n, row.stub)
  const contentI18n = parseI18nJson(row.content_i18n, row.content)
  return {
    id: row.id,
    title: primaryFromI18n(titleI18n, row.title),
    stub: primaryFromI18n(stubI18n, row.stub),
    content: primaryFromI18n(contentI18n, row.content),
    titleI18n,
    stubI18n,
    contentI18n,
    image: row.image,
    linkPath: row.linkPath ?? row.link_path ?? '',
    category: row.category || 'promo',
  }
}

// 确保列存在
async function ensureColumn(column, ddl) {
  try {
    await query(`SELECT ${column} FROM activities LIMIT 1`)
  } catch {
    await execute(ddl)
  }
}

// 确保活动表结构
export async function ensureActivitiesSchema() {
  await ensureColumn('link_path', 'ALTER TABLE activities ADD COLUMN link_path VARCHAR(512) DEFAULT ""')
  await ensureColumn('category', `ALTER TABLE activities ADD COLUMN category VARCHAR(32) DEFAULT 'promo'`)
  await ensureColumn('title_i18n', 'ALTER TABLE activities ADD COLUMN title_i18n JSON NULL')
  await ensureColumn('stub_i18n', 'ALTER TABLE activities ADD COLUMN stub_i18n JSON NULL')
  await ensureColumn('content_i18n', 'ALTER TABLE activities ADD COLUMN content_i18n JSON NULL')
  await migrateActivitiesI18n()
}

// 迁移活动I18n
async function migrateActivitiesI18n() {
  const rows = await query(
    'SELECT id, title, stub, content, title_i18n, stub_i18n, content_i18n FROM activities',
  )
  for (const row of rows) {
    if (row.title_i18n != null) continue
    const titleI18n = serializeI18n(parseI18nJson(null, row.title))
    const stubI18n = serializeI18n(parseI18nJson(null, row.stub))
    const contentI18n = serializeI18n(parseI18nJson(null, row.content))
    await execute(
      'UPDATE activities SET title_i18n = ?, stub_i18n = ?, content_i18n = ? WHERE id = ?',
      [titleI18n, stubI18n, contentI18n, row.id],
    )
  }
}

// 准备I18n负载
function prepareI18nPayload(data) {
  const titleI18n = normalizeI18nInput(data.titleI18n, data.title)
  const stubI18n = normalizeI18nInput(data.stubI18n, data.stub)
  const contentI18n = normalizeI18nInput(data.contentI18n, data.content)
  return {
    title: primaryFromI18n(titleI18n, data.title),
    stub: primaryFromI18n(stubI18n, data.stub),
    content: primaryFromI18n(contentI18n, data.content),
    titleI18n: serializeI18n(titleI18n),
    stubI18n: serializeI18n(stubI18n),
    contentI18n: serializeI18n(contentI18n),
  }
}

// 列出活动
export async function listActivities() {
  await ensureActivitiesSchema()
  const rows = await query(
    `SELECT id, title, stub, image, content, link_path AS linkPath, category,
            title_i18n, stub_i18n, content_i18n
     FROM activities ORDER BY id ASC`,
  )
  return rows.map(mapActivity)
}

// 获取活动 by ID
export async function getActivity(id) {
  await ensureActivitiesSchema()
  const row = await queryOne(
    `SELECT id, title, stub, image, content, link_path AS linkPath, category,
            title_i18n, stub_i18n, content_i18n
     FROM activities WHERE id = ?`,
    [Number(id)],
  )
  return mapActivity(row)
}

// 创建活动
export async function createActivity(data) {
  await ensureActivitiesSchema()
  const id = data.id || (Date.now() % 1000000)
  const i18n = prepareI18nPayload(data)
  await execute(
    `INSERT INTO activities (
      id, title, stub, image, content, link_path, category, title_i18n, stub_i18n, content_i18n
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      i18n.title,
      i18n.stub,
      data.image || '',
      i18n.content,
      data.linkPath || '',
      data.category || 'promo',
      i18n.titleI18n,
      i18n.stubI18n,
      i18n.contentI18n,
    ],
  )
  return getActivity(id)
}

// 更新活动
export async function updateActivity(id, data) {
  await ensureActivitiesSchema()
  const i18n = prepareI18nPayload(data)
  await execute(
    `UPDATE activities SET
      title = ?, stub = ?, image = ?, content = ?, link_path = ?, category = ?,
      title_i18n = ?, stub_i18n = ?, content_i18n = ?
     WHERE id = ?`,
    [
      i18n.title,
      i18n.stub,
      data.image || '',
      i18n.content,
      data.linkPath || '',
      data.category || 'promo',
      i18n.titleI18n,
      i18n.stubI18n,
      i18n.contentI18n,
      Number(id),
    ],
  )
  return getActivity(id)
}

// 删除活动
export async function deleteActivity(id) {
  await execute('DELETE FROM activities WHERE id = ?', [Number(id)])
  return { ok: true }
}
