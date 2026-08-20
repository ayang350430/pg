/**
 * 钱包对账脚本：对比 wallet_log 累计与用户表余额
 * 用法: node backend/scripts/reconcile-wallets.mjs [userId]
 */
import { pingDb } from '../db.mjs'
import { ensureWalletSchema, reconcileBalances } from '../services/wallet.mjs'
import { config } from '../config.mjs'

const userId = process.argv[2] ? Number(process.argv[2]) : undefined

async function main() {
  await pingDb()
  await ensureWalletSchema()
  const mismatches = await reconcileBalances(userId ? { userId } : {})

  if (!mismatches.length) {
    console.log('[reconcile] OK — 所有用户对账一致')
    return
  }

  console.log(`[reconcile] 发现 ${mismatches.length} 个不一致用户:`)
  for (const row of mismatches) {
    console.log(JSON.stringify(row))
  }
  process.exitCode = 1
}

main().catch((err) => {
  console.error('[reconcile] failed', config.mysql.database, err)
  process.exit(1)
})
