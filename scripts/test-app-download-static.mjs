import fs from 'node:fs'
import path from 'node:path'
import http from 'node:http'
import express from '../backend/node_modules/express/index.js'
import { fileURLToPath } from 'node:url'
import { mountFrontend } from '../backend/frontendStatic.mjs'

function isApkResponse(res) {
  const type = (res.headers.get('content-type') || '').toLowerCase()
  if (type.includes('text/html')) return false
  return type.includes('android.package-archive')
    || type.includes('octet-stream')
    || type.includes('application/zip')
}

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')
const DIST = path.join(ROOT, 'dist')

function assert(name, cond) {
  if (!cond) throw new Error(`FAIL: ${name}`)
  console.log(`PASS: ${name}`)
}

async function head(url) {
  return fetch(url, { method: 'HEAD' })
}

function startServer() {
  const app = express()
  mountFrontend(app)
  return new Promise((resolve) => {
    const server = http.createServer(app)
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address()
      resolve({ server, base: `http://127.0.0.1:${port}` })
    })
  })
}

const { server, base } = await startServer()

try {
  const missing = await head(`${base}/downloads/pg-baxi.apk`)
  assert('missing apk is not html', !(missing.headers.get('content-type') || '').includes('text/html'))
  assert('missing apk returns 404', missing.status === 404)

  const apkPath = path.join(DIST, 'downloads', 'pg-baxi.apk')
  fs.mkdirSync(path.dirname(apkPath), { recursive: true })
  fs.writeFileSync(apkPath, Buffer.from('PK\x03\x04test-apk-placeholder'))
  const present = await head(`${base}/downloads/pg-baxi.apk`)
  assert('present apk returns 200', present.status === 200)
  assert('present apk passes isApkResponse', isApkResponse(present))

  const home = await head(`${base}/`)
  assert('home still returns 200', home.status === 200)

  fs.unlinkSync(apkPath)
  console.log('All static download tests passed')
} finally {
  server.close()
}
