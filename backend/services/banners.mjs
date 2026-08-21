import { query, execute } from '../db.mjs'
import { parseI18nJson, primaryFromI18n } from './i18nContent.mjs'
import { ensureBannersSchema } from './admin/banners.mjs'

function mapPublicBanner(row) {
  const titleI18n = parseI18nJson(row.title_i18n, '')
  const subtitleI18n = parseI18nJson(row.subtitle_i18n, '')
  const imageI18n = parseI18nJson(row.image_i18n, '')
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

export async function ensureDefaultBanners() {
  await ensureBannersSchema()
}

export async function getBanners() {
  await ensureBannersSchema()
  const rows = await query(
    `SELECT id, type, title, subtitle, image, title_i18n, subtitle_i18n, image_i18n
     FROM banners ORDER BY id`,
  )
  return rows.map(mapPublicBanner)
}
