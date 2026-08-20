/** 可选预设头像（与后端 AVATAR_PRESETS 保持一致） */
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

/** 旧版 SVG 预设 → 新版 2.5D WebP，兼容已保存头像 */
const AVATAR_LEGACY_MAP = Object.fromEntries(
  Array.from({ length: 8 }, (_, i) => {
    const n = i + 1
    return [`/static/avatars/p${n}.svg`, `/static/avatars/p${n}.webp`]
  }),
)

export function resolveAvatarSrc(user) {
  const raw = String(user?.avatar || '').trim()
  if (!raw) return ''
  let src = raw
  if (!(raw.startsWith('http') || raw.startsWith('/') || raw.startsWith('data:'))) {
    src = `/${raw.replace(/^\/+/, '')}`
  }
  return AVATAR_LEGACY_MAP[src] || src
}

export function avatarInitial(user) {
  const name = String(user?.username || '?').trim()
  return (name[0] || '?').toUpperCase()
}

/** 压缩后转 dataURL，便于 JSON 上传 */
export function fileToAvatarDataUrl(file, maxSize = 512, quality = 0.86) {
  return new Promise((resolve, reject) => {
    if (!file || !file.type?.startsWith('image/')) {
      reject(new Error('请选择图片文件'))
      return
    }
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('读取图片失败'))
    reader.onload = () => {
      const img = new Image()
      img.onerror = () => reject(new Error('图片无法解析'))
      img.onload = () => {
        const scale = Math.min(1, maxSize / Math.max(img.width, img.height))
        const w = Math.max(1, Math.round(img.width * scale))
        const h = Math.max(1, Math.round(img.height * scale))
        const canvas = document.createElement('canvas')
        canvas.width = w
        canvas.height = h
        const ctx = canvas.getContext('2d')
        ctx.drawImage(img, 0, 0, w, h)
        resolve(canvas.toDataURL('image/jpeg', quality))
      }
      img.src = String(reader.result)
    }
    reader.readAsDataURL(file)
  })
}
