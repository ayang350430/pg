import { resolveImageUrl } from '@/utils/media'

function trim(v) {
  return String(v || '').trim()
}

export function isLikelyImageUrl(src) {
  const v = trim(src)
  if (!v) return false
  if (v.startsWith('data:image')) return true
  if (/\.(png|jpe?g|webp|gif|svg)(\?|#|$)/i.test(v)) return true
  if (v.startsWith('/uploads/') || v.startsWith('/static/')) return true
  return false
}

export function hasPayQr(item = {}) {
  return Boolean(trim(item.payload) || trim(item.url))
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('无法读取收款码图片'))
    img.src = src
  })
}

function imageToImageData(img) {
  const canvas = document.createElement('canvas')
  const max = 1200
  const scale = Math.min(1, max / Math.max(img.naturalWidth || img.width, img.naturalHeight || img.height, 1))
  canvas.width = Math.max(1, Math.round((img.naturalWidth || img.width) * scale))
  canvas.height = Math.max(1, Math.round((img.naturalHeight || img.height) * scale))
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
  return ctx.getImageData(0, 0, canvas.width, canvas.height)
}

/** 从后台上传的收款码图片里读出付款链接 */
export async function decodeQrFromImage(src) {
  const url = trim(src)
  if (!url) return ''
  try {
    const [{ default: jsQR }, img] = await Promise.all([
      import('jsqr'),
      loadImage(url),
    ])
    const imageData = imageToImageData(img)
    const code = jsQR(imageData.data, imageData.width, imageData.height, { inversionAttempts: 'attemptBoth' })
    return trim(code?.data)
  } catch {
    return ''
  }
}

/** 按付款链接重新生成一张二维码，格子用整数倍放大，避免糊成小点 */
export async function generateQrDataUrl(payload) {
  const data = trim(payload)
  if (!data) return ''
  const { default: QRCode } = await import('qrcode')
  return QRCode.toDataURL(data, {
    errorCorrectionLevel: 'L',
    margin: 2,
    scale: 8,
    color: { dark: '#000000', light: '#ffffff' },
  })
}

/** 转义：读原图内容 → 重新生成二维码 */
export async function resolvePayQrSrc(item = {}) {
  let payload = trim(item.payload)
  const imageSrc = isLikelyImageUrl(item.url) ? resolveImageUrl(item.url) : ''
  if (!payload && imageSrc) payload = await decodeQrFromImage(imageSrc)
  if (!payload && trim(item.url) && !isLikelyImageUrl(item.url)) payload = trim(item.url)
  if (payload) return generateQrDataUrl(payload)
  return imageSrc
}
