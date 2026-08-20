import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import crypto from 'node:crypto'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const UPLOAD_ROOT = path.resolve(__dirname, '../../public/uploads/banners')
const ACTIVITY_UPLOAD_ROOT = path.resolve(__dirname, '../../public/uploads/activities')
const PAYMENT_UPLOAD_ROOT = path.resolve(__dirname, '../../public/uploads/payment')
const AVATAR_UPLOAD_ROOT = path.resolve(__dirname, '../../public/uploads/avatars')

/** 可选默认头像（2.5D WebP） */
export const AVATAR_PRESETS = [
  '/static/avatars/p1.webp',
  '/static/avatars/p2.webp',
  '/static/avatars/p3.webp',
  '/static/avatars/p4.webp',
  '/static/avatars/p5.webp',
  '/static/avatars/p6.webp',
  '/static/avatars/p7.webp',
  '/static/avatars/p8.webp',
]

const AVATAR_LEGACY_MAP = Object.fromEntries(
  Array.from({ length: 8 }, (_, i) => {
    const n = i + 1
    return [`/static/avatars/p${n}.svg`, `/static/avatars/p${n}.webp`]
  }),
)

function isAllowedAvatarPath(url) {
  const u = String(url || '').trim()
  if (AVATAR_PRESETS.includes(u)) return true
  if (AVATAR_LEGACY_MAP[u]) return true
  if (/^\/uploads\/avatars\/[a-zA-Z0-9._-]+$/.test(u)) return true
  return false
}

// 图片MIME类型到扩展名的映射
const MIME_EXT = {
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
}

// 从Data URL获取图片扩展名
function extFromDataUrl(dataUrl) {
  const m = String(dataUrl).match(/^data:(image\/[a-z0-9.+-]+);base64,/i)
  if (!m) return '.jpg'
  return MIME_EXT[m[1].toLowerCase()] || '.jpg'
}

// 解析Data URL
function parseDataUrl(dataUrl) {
  const raw = String(dataUrl || '').trim()
  const m = raw.match(/^data:(image\/[a-z0-9.+-]+);base64,(.+)$/i)
  if (!m) throw new Error('请上传图片文件')
  const buffer = Buffer.from(m[2], 'base64')
  if (!buffer.length) throw new Error('图片内容为空')
  if (buffer.length > 5 * 1024 * 1024) throw new Error('图片不能超过 5MB')
  return { mime: m[1].toLowerCase(), buffer }
}

// 保存用户头像上传
export async function saveAvatarUpload(dataUrl, userId) {
  const id = String(userId || 'u').replace(/[^0-9]/g, '') || 'u'
  const { mime, buffer } = parseDataUrl(dataUrl)
  if (!['image/jpeg', 'image/jpg', 'image/png', 'image/webp'].includes(mime)) {
    throw new Error('仅支持 JPG / PNG / WEBP')
  }
  if (buffer.length > 2 * 1024 * 1024) throw new Error('头像不能超过 2MB')
  await fs.mkdir(AVATAR_UPLOAD_ROOT, { recursive: true })
  const ext = MIME_EXT[mime] || '.jpg'
  const name = `u${id}-${Date.now()}-${crypto.randomBytes(3).toString('hex')}${ext}`
  const abs = path.join(AVATAR_UPLOAD_ROOT, name)
  await fs.writeFile(abs, buffer)
  return {
    url: `/uploads/avatars/${name}`,
    filename: name,
  }
}

export function resolveAvatarPreset(preset) {
  const u = String(preset || '').trim()
  const normalized = AVATAR_LEGACY_MAP[u] || u
  if (!AVATAR_PRESETS.includes(normalized)) throw new Error('无效的头像选项')
  return normalized
}

export { AVATAR_PRESETS as listAvatarPresets, isAllowedAvatarPath }

export async function saveBannerUpload(dataUrl) {
  return saveImageUpload(dataUrl, UPLOAD_ROOT, 'banner', '/uploads/banners')
}

export async function saveActivityUpload(dataUrl) {
  return saveImageUpload(dataUrl, ACTIVITY_UPLOAD_ROOT, 'activity', '/uploads/activities')
}

async function saveImageUpload(dataUrl, rootDir, prefix, urlBase) {
  const { mime, buffer } = parseDataUrl(dataUrl)
  await fs.mkdir(rootDir, { recursive: true })
  const ext = MIME_EXT[mime] || extFromDataUrl(dataUrl)
  const name = `${prefix}-${Date.now()}-${crypto.randomBytes(4).toString('hex')}${ext}`
  const abs = path.join(rootDir, name)
  await fs.writeFile(abs, buffer)
  return {
    url: `${urlBase}/${name}`,
    filename: name,
  }
}

export async function savePaymentQrUpload(dataUrl, kind = 'qr') {
  const { mime, buffer } = parseDataUrl(dataUrl)
  await fs.mkdir(PAYMENT_UPLOAD_ROOT, { recursive: true })
  const ext = MIME_EXT[mime] || extFromDataUrl(dataUrl)
  const safeKind = String(kind || 'qr').replace(/[^a-z0-9_-]/gi, '')
  const name = `${safeKind || 'qr'}-${Date.now()}-${crypto.randomBytes(4).toString('hex')}${ext}`
  const abs = path.join(PAYMENT_UPLOAD_ROOT, name)
  await fs.writeFile(abs, buffer)
  return {
    url: `/uploads/payment/${name}`,
    filename: name,
  }
}
