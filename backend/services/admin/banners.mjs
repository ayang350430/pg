import { query, queryOne, execute } from '../../db.mjs'
import {
  parseI18nJson,
  normalizeI18nInput,
  primaryFromI18n,
  serializeI18n,
} from '../i18nContent.mjs'

function mapBanner(row) {
  if (!row) return row
  const titleI18n = parseI18nJson(row.title_i18n, row.title)
  const subtitleI18n = parseI18nJson(row.subtitle_i18n, row.subtitle)
  const imageI18n = parseI18nJson(row.image_i18n, row.image)
  return {
    id: row.id,
    type: row.type || '',
    title: primaryFromI18n(titleI18n, row.title),
    subtitle: primaryFromI18n(subtitleI18n, row.subtitle),
    image: primaryFromI18n(imageI18n, row.image),
    titleI18n,
    subtitleI18n,
    imageI18n,
  }
}

async function ensureColumn(column, ddl) {
  try {
    await query(`SELECT ${column} FROM banners LIMIT 1`)
  } catch {
    await execute(ddl)
  }
}

export async function ensureBannersSchema() {
  await ensureColumn('title_i18n', 'ALTER TABLE banners ADD COLUMN title_i18n JSON NULL')
  await ensureColumn('subtitle_i18n', 'ALTER TABLE banners ADD COLUMN subtitle_i18n JSON NULL')
  await ensureColumn('image_i18n', 'ALTER TABLE banners ADD COLUMN image_i18n JSON NULL')
  await migrateBannersI18n()
}

async function migrateBannersI18n() {
  const rows = await query(
    'SELECT id, title, subtitle, image, title_i18n, subtitle_i18n, image_i18n FROM banners',
  )
  for (const row of rows) {
    if (row.title_i18n != null) continue
    await execute(
      'UPDATE banners SET title_i18n = ?, subtitle_i18n = ?, image_i18n = ? WHERE id = ?',
      [
        serializeI18n(parseI18nJson(null, row.title)),
        serializeI18n(parseI18nJson(null, row.subtitle)),
        serializeI18n(parseI18nJson(null, row.image)),
        row.id,
      ],
    )
  }
}

function prepareI18nPayload(data) {
  const titleI18n = normalizeI18nInput(data.titleI18n, data.title)
  const subtitleI18n = normalizeI18nInput(data.subtitleI18n, data.subtitle)
  const imageI18n = normalizeI18nInput(data.imageI18n, data.image)
  return {
    title: primaryFromI18n(titleI18n, data.title),
    subtitle: primaryFromI18n(subtitleI18n, data.subtitle),
    image: primaryFromI18n(imageI18n, data.image),
    titleI18n: serializeI18n(titleI18n),
    subtitleI18n: serializeI18n(subtitleI18n),
    imageI18n: serializeI18n(imageI18n),
  }
}

const BANNER_FIELDS = `id, type, title, subtitle, image, title_i18n, subtitle_i18n, image_i18n`

export async function listBanners() {
  await ensureBannersSchema()
  const rows = await query(`SELECT ${BANNER_FIELDS} FROM banners ORDER BY id ASC`)
  return rows.map(mapBanner)
}

export async function getBanner(id) {
  await ensureBannersSchema()
  const row = await queryOne(`SELECT ${BANNER_FIELDS} FROM banners WHERE id = ?`, [Number(id)])
  return mapBanner(row)
}

export async function createBanner(data) {
  await ensureBannersSchema()
  const id = data.id || Date.now() % 1000000
  const payload = prepareI18nPayload(data)
  await execute(
    `INSERT INTO banners (id, type, title, subtitle, image, title_i18n, subtitle_i18n, image_i18n)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      data.type || '',
      payload.title,
      payload.subtitle,
      payload.image,
      payload.titleI18n,
      payload.subtitleI18n,
      payload.imageI18n,
    ],
  )
  return getBanner(id)
}

export async function updateBanner(id, data) {
  await ensureBannersSchema()
  const existing = await getBanner(id)
  if (!existing) return null
  const merged = {
    ...existing,
    ...data,
    titleI18n: data.titleI18n ?? existing.titleI18n,
    subtitleI18n: data.subtitleI18n ?? existing.subtitleI18n,
    imageI18n: data.imageI18n ?? existing.imageI18n,
  }
  const payload = prepareI18nPayload(merged)
  await execute(
    `UPDATE banners SET type = ?, title = ?, subtitle = ?, image = ?,
      title_i18n = ?, subtitle_i18n = ?, image_i18n = ? WHERE id = ?`,
    [
      data.type ?? existing.type ?? '',
      payload.title,
      payload.subtitle,
      payload.image,
      payload.titleI18n,
      payload.subtitleI18n,
      payload.imageI18n,
      Number(id),
    ],
  )
  return getBanner(id)
}

export async function deleteBanner(id) {
  await execute('DELETE FROM banners WHERE id = ?', [Number(id)])
  return { ok: true }
}
