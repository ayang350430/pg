import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'
import { VitePWA } from 'vite-plugin-pwa'
import { fileURLToPath, URL } from 'node:url'
import { injectSocialMetaHtml } from './backend/utils/socialMeta.mjs'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const publicSiteUrl = (env.VITE_PUBLIC_SITE_URL || 'https://pginssollweb.cc').trim().replace(/\/$/, '')

  return {
  plugins: [
    vue(),
    {
      name: 'inject-public-site-url',
      transformIndexHtml(html) {
        const safeUrl = publicSiteUrl.replace(/"/g, '')
        let next = html.replace(
          '<head>',
          `<head>\n    <script>window.__PG_PUBLIC_SITE_URL__="${safeUrl}";</script>\n    <script src="/pg-site-bootstrap.js"></script>`,
        )
        next = injectSocialMetaHtml(next, { siteUrl: publicSiteUrl, path: '/' })
        return next
      },
    },
    VitePWA({ // PWA 配置
      registerType: 'autoUpdate',
      includeAssets: ['apple-touch-icon.png', 'pwa-192x192.png', 'pwa-512x512.png'],
      manifest: {
        name: 'Panda Herói',
        short_name: 'Panda Herói',
        description: 'Panda Herói - 精品电子游戏平台，注册即享奖励',
        theme_color: '#1a0a2e',
        background_color: '#1a0a2e',
        display: 'standalone',
        orientation: 'portrait',
        scope: '/',
        start_url: '/',
        icons: [
          {
            src: 'pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png',
          },
          {
            src: 'pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/downloads\//],
        cleanupOutdatedCaches: true,
        skipWaiting: true,
        clientsClaim: true,
      },
    }),
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  css: {
    preprocessorOptions: {
      scss: {
        silenceDeprecations: ['import'],
      },
    },
  },
  server: {
    port: 5180,
    proxy: {
      '/api': {
        target: 'http://localhost:8080',
        changeOrigin: true,
      },
    },
  },
}
})
