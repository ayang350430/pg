import { query, execute } from '../db.mjs'
import { banners as defaultBanners } from '../scripts/seed-data.mjs'
import { parseI18nJson, primaryFromI18n } from './i18nContent.mjs'
import { ensureBannersSchema } from './admin/banners.mjs'

/** 仅迁移已知失效的 CDN，本地 /static 与后台上传路径不再覆盖 */
const BROKEN_IMAGE_PREFIXES = [
  'https://cdn.api-bet.com/',
  'https://cdn.bbrjogo.com/',
]

function isBrokenBannerImage(url) {
  const s = String(url || '').trim()
  if (!s) return true
  return BROKEN_IMAGE_PREFIXES.some((p) => s.startsWith(p))
}

function mapPublicBanner(row) {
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

export async function ensureDefaultBanners() {
  await ensureBannersSchema()
  const rows = await query('SELECT id, image FROM banners')
  const byId = new Map(rows.map((r) => [Number(r.id), r]))

  // 仅首次（表为空）写入默认轮播；管理员删除后不应在重启时恢复
  if (rows.length === 0) {
    for (const b of defaultBanners) {
      const titleI18n = JSON.stringify(parseI18nJson(null, b.title))
      const subtitleI18n = JSON.stringify(parseI18nJson(null, b.subtitle))
      const imageI18n = JSON.stringify(parseI18nJson(null, b.image))
      await execute(
        `INSERT INTO banners (id, type, title, subtitle, image, title_i18n, subtitle_i18n, image_i18n)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [b.id, b.type, b.title, b.subtitle, b.image, titleI18n, subtitleI18n, imageI18n],
      )
    }
    return
  }

  // 仅修复仍存在的默认条目上的失效 CDN 图片
  for (const b of defaultBanners) {
    const existing = byId.get(b.id)
    if (existing && isBrokenBannerImage(existing.image)) {
      const titleI18n = JSON.stringify(parseI18nJson(null, b.title))
      const subtitleI18n = JSON.stringify(parseI18nJson(null, b.subtitle))
      const imageI18n = JSON.stringify(parseI18nJson(null, b.image))
      await execute(
        `UPDATE banners SET type = ?, title = ?, subtitle = ?, image = ?,
          title_i18n = ?, subtitle_i18n = ?, image_i18n = ? WHERE id = ?`,
        [b.type, b.title, b.subtitle, b.image, titleI18n, subtitleI18n, imageI18n, b.id],
      )
    }
  }
}

export async function getBanners() {
  await ensureBannersSchema()
  const rows = await query(
    `SELECT id, type, title, subtitle, image, title_i18n, subtitle_i18n, image_i18n
     FROM banners ORDER BY id`,
  )
  const fallback = new Map(defaultBanners.map((b) => [b.id, b.image]))
  return rows.map((row) => {
    const mapped = mapPublicBanner(row)
    const fbImage = fallback.get(Number(row.id)) || ''
    if (!String(mapped.image || '').trim() && fbImage) {
      mapped.image = fbImage
      if (mapped.imageI18n && !Object.values(mapped.imageI18n).some((v) => String(v || '').trim())) {
        mapped.imageI18n = parseI18nJson(null, fbImage)
      }
    }
    return mapped
  })
}
