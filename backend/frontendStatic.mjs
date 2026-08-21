import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import express from 'express'
import { config } from './config.mjs'
import { resolvePublicSiteUrl } from './utils/publicSiteUrl.mjs'
import { injectSocialMetaHtml } from './utils/socialMeta.mjs'
import { getLocaleConfig } from './services/localeSettings.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const PROJECT_ROOT = path.resolve(__dirname, '..')

/** 前端构建目录，可用 FRONTEND_DIST 覆盖 */
export function resolveFrontendDist() {
  const custom = process.env.FRONTEND_DIST?.trim()
  if (custom) return path.resolve(custom)
  return path.join(PROJECT_ROOT, 'dist')
}

export function resolveUploadsDir() {
  return path.join(PROJECT_ROOT, 'public', 'uploads')
}

/** 旧版前端请求 .jpg /static/images/home/ → 实际 webp 在 images/home/ */
function mountLegacyHomeImages(app, distDir) {
  const homeDir = path.join(distDir, 'images', 'home')
  if (!fs.existsSync(homeDir)) return

  const basenameAliases = {
    kff00000025112756: 'kff0000025112756',
  }

  app.use((req, res, next) => {
    const m = req.path.match(/^\/(?:static\/images\/home|images\/home)\/([^/]+)\.jpe?g$/i)
    if (!m) return next()

    let base = m[1]
    if (basenameAliases[base]) base = basenameAliases[base]

    const webpFile = path.join(homeDir, `${base}.webp`)
    if (!fs.existsSync(webpFile)) return next()

    res.type('image/webp')
    res.setHeader('Cache-Control', 'public, max-age=604800')
    return res.sendFile(webpFile, (err) => err && next(err))
  })
}

/** 后台上传图片：/uploads/banners、/uploads/activities、/uploads/payment */
export function mountUploads(app) {
  const uploadsDir = resolveUploadsDir()
  fs.mkdirSync(uploadsDir, { recursive: true })
  fs.mkdirSync(path.join(uploadsDir, 'banners'), { recursive: true })
  fs.mkdirSync(path.join(uploadsDir, 'activities'), { recursive: true })
  fs.mkdirSync(path.join(uploadsDir, 'payment'), { recursive: true })
  fs.mkdirSync(path.join(uploadsDir, 'games'), { recursive: true })
  fs.mkdirSync(path.join(uploadsDir, 'avatars'), { recursive: true })
  app.use('/uploads', express.static(uploadsDir, { maxAge: '7d' }))
  console.log(`[static] 上传目录 → ${uploadsDir}`)
  return uploadsDir
}

/** 托管 dist；dist 不存在时跳过（仅 API + uploads） */
export function mountFrontend(app) {
  mountUploads(app)

  if (process.env.SERVE_FRONTEND === 'false') {
    console.log('[static] SERVE_FRONTEND=false，不托管 dist')
    return false
  }

  const distDir = resolveFrontendDist()
  const indexFile = path.join(distDir, 'index.html')
  if (!fs.existsSync(indexFile)) {
    console.log(`[static] 未找到 ${indexFile}，请先在上级目录执行 npm run build`)
    return false
  }

  mountLegacyHomeImages(app, distDir)

  let localeCache = { at: 0, defaultLocale: 'zh-CN' }
  async function resolveShareLocale() {
    const now = Date.now()
    if (now - localeCache.at < 15000 && localeCache.defaultLocale) {
      return localeCache.defaultLocale
    }
    try {
      const cfg = await getLocaleConfig()
      localeCache = { at: now, defaultLocale: cfg.defaultLocale || 'zh-CN' }
    } catch {
      /* keep last known */
    }
    return localeCache.defaultLocale
  }

  async function sendIndexHtml(req, res, next) {
    try {
      let html = fs.readFileSync(indexFile, 'utf8')
      const siteUrl = resolvePublicSiteUrl(req, config.publicSiteUrl)
      const safeSiteUrl = siteUrl.replace(/"/g, '')
      const inject = `<script>window.__PG_PUBLIC_SITE_URL__="${safeSiteUrl}";</script>`
      if (html.includes('__PG_PUBLIC_SITE_URL__')) {
        html = html.replace(
          /<script>window\.__PG_PUBLIC_SITE_URL__="[^"]*";<\/script>/,
          inject,
        )
      } else {
        html = html.replace(
          '<meta charset="UTF-8" />',
          `<meta charset="UTF-8" />\n    ${inject}\n    <script src="/pg-site-bootstrap.js"></script>`,
        )
      }
      const inviteCode = String(req.query?.code || '').trim()
      const locale = await resolveShareLocale()
      html = injectSocialMetaHtml(html, {
        siteUrl,
        path: req.originalUrl || req.url || '/',
        inviteCode,
        locale,
      })
      res.setHeader('Content-Type', 'text/html; charset=utf-8')
      res.setHeader('Cache-Control', 'no-cache')
      return res.send(html)
    } catch (err) {
      return next(err)
    }
  }

  app.use(express.static(distDir, { index: false, maxAge: '7d' }))

  app.get('*', (req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next()
    if (req.path.startsWith('/api')) return next()
    if (/^\/(images|static|assets|uploads|downloads)\//.test(req.path)) {
      return res.status(404).end()
    }
    sendIndexHtml(req, res, next).catch(next)
  })

  const homeImgDir = path.join(distDir, 'images', 'home')
  if (fs.existsSync(homeImgDir)) {
    const sample = fs.readdirSync(homeImgDir).filter((f) => f.endsWith('.webp')).slice(0, 3)
    console.log(`[static] 首页图片 → ${homeImgDir} (${sample.join(', ') || '无 webp'})`)
  } else {
    console.warn(`[static] 未找到 ${homeImgDir}，经典游戏厂商图将无法显示`)
  }

  console.log(`[static] 前端页面 → ${distDir}`)
  return true
}
