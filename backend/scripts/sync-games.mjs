import dotenv from 'dotenv'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { pingDb } from '../db.mjs'
import { ensureGamesSchema } from '../services/admin/gamesSchema.mjs'
import { config } from '../config.mjs'
import { ensureSyncProviders, syncGamesFromUpstream } from '../services/gameSync.mjs'
import { mirrorAllGameImages } from '../services/gameImages.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
dotenv.config({ path: path.join(__dirname, '../../.env') })
dotenv.config({ path: path.join(__dirname, '../.env') })

const codes = process.argv.slice(2).filter(Boolean)
const apiCodes = codes.length ? codes.map((c) => c.toUpperCase()) : config.gameApi.syncCodes

async function main() {
  await pingDb()
  await ensureGamesSchema()
  await ensureSyncProviders()
  console.log('[sync] 开始同步:', apiCodes.join(', '))
  const total = await syncGamesFromUpstream(apiCodes)
  console.log(`[sync] 完成，共写入 ${total} 款游戏`)

  if (process.argv.includes('--mirror')) {
    console.log('[sync] 开始本地化游戏封面…')
    const stats = await mirrorAllGameImages({ force: false })
    console.log('[sync] 封面本地化完成:', stats)
  }
}

main().catch((err) => {
  console.error('[sync] 失败:', err.message)
  process.exit(1)
})
