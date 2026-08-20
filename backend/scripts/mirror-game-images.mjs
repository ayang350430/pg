/**
 * 将游戏封面从远程 CDN 下载到本地 /uploads/games/ 并更新数据库
 *
 * 用法:
 *   node backend/scripts/mirror-game-images.mjs
 *   node backend/scripts/mirror-game-images.mjs --force
 *   node backend/scripts/mirror-game-images.mjs --provider=pg
 *   node backend/scripts/mirror-game-images.mjs --limit=50
 *   node backend/scripts/mirror-game-images.mjs --dry-run
 */
import dotenv from 'dotenv'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { pingDb } from '../db.mjs'
import { ensureGamesSchema } from '../services/admin/gamesSchema.mjs'
import { mirrorAllGameImages, resolveGameUploadRoot } from '../services/gameImages.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
dotenv.config({ path: path.join(__dirname, '../../.env') })
dotenv.config({ path: path.join(__dirname, '../.env') })

function readArg(name) {
  const prefix = `--${name}=`
  const hit = process.argv.find((a) => a.startsWith(prefix))
  return hit ? hit.slice(prefix.length) : ''
}

const force = process.argv.includes('--force')
const dryRun = process.argv.includes('--dry-run')
const provider = readArg('provider') || 'all'
const limit = Number(readArg('limit') || 0)

async function main() {
  await pingDb()
  await ensureGamesSchema()

  console.log('[mirror] 本地目录:', resolveGameUploadRoot())
  console.log('[mirror] 参数:', { force, dryRun, provider, limit: limit || '全部' })

  const stats = await mirrorAllGameImages({
    force,
    dryRun,
    provider,
    limit,
    onProgress({ index, total, game, result, dryRun: isDry }) {
      if (!result) return
      if (isDry) {
        console.log(`[mirror] [dry-run ${index}/${total}] ${game.id} ← ${game.image || game.image_remote}`)
        return
      }
      if (result?.skipped) {
        console.log(`[mirror] [${index}/${total}] 跳过 ${game.id} (已本地化)`)
      } else if (result?.ok) {
        console.log(`[mirror] [${index}/${total}] OK ${game.id} → ${result.url}`)
      } else {
        console.warn(`[mirror] [${index}/${total}] FAIL ${game.id}: ${result?.reason}`)
      }
    },
  })

  console.log('[mirror] 完成:', stats)
  if (stats.errors.length) {
    console.log('[mirror] 失败样例:', stats.errors.slice(0, 5))
  }
  console.log('[mirror] 若首页图不显示，在服务器执行:')
  console.log('  ln -sfn /www/wwwroot/pg/public/uploads /www/wwwroot/pg/dist/uploads')
  console.log('  curl -I https://你的域名/uploads/games/pg/pg-48.webp')
  if (stats.failed > 0) process.exitCode = 1
}

main().catch((err) => {
  console.error('[mirror] 失败:', err.message)
  process.exit(1)
})
