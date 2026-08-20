/**
 * 批量发放合营月结佣金（适合 cron / 手动执行）
 * 服务端也会在每月 10 号（上海时区）自动执行，见 partnershipSettlementWorker.mjs
 * 用法:
 *   node backend/scripts/settle-partnerships.mjs           # 默认结算上个月
 *   node backend/scripts/settle-partnerships.mjs 2026-07   # 指定月份
 *   node backend/scripts/settle-partnerships.mjs --user 1 2026-07  # 仅单个代理
 *   node backend/scripts/settle-partnerships.mjs --auto-now  # 模拟自动任务（忽略日期）
 */
import { settleAllPartnerships, payPartnershipCommissionWithMessage } from '../services/partnershipSettlement.mjs'
import { currentYearMonth, previousYearMonth } from '../services/partnershipStats.mjs'
import { runAutoPartnershipSettlementIfDue } from '../services/partnershipSettlementWorker.mjs'

const args = process.argv.slice(2)
let userId = null
let autoNow = false
const rest = []
for (let i = 0; i < args.length; i += 1) {
  if (args[i] === '--user' && args[i + 1]) {
    userId = Number(args[++i])
  } else if (args[i] === '--auto-now') {
    autoNow = true
  } else {
    rest.push(args[i])
  }
}

const month = rest[0] || previousYearMonth(currentYearMonth())

async function main() {
  if (autoNow) {
    const result = await runAutoPartnershipSettlementIfDue({ force: true })
    console.log(JSON.stringify(result, null, 2))
    process.exit(result.skipped && result.reason !== 'in_progress' ? 0 : 0)
    return
  }
  if (userId) {
    const result = await payPartnershipCommissionWithMessage(userId, month)
    console.log(JSON.stringify({ month, userId, ...result }, null, 2))
    process.exit(result.ok ? 0 : 1)
    return
  }

  const batch = await settleAllPartnerships(month)
  console.log(JSON.stringify(batch, null, 2))
  process.exit(batch.summary.failed > 0 ? 1 : 0)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
