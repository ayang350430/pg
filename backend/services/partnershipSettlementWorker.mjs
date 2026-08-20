import { queryOne, execute } from '../db.mjs'
import { config } from '../config.mjs'
import { settleAllPartnerships } from './partnershipSettlement.mjs'
import { currentYearMonth, previousYearMonth } from './partnershipStats.mjs'

const SETTING_KEY = 'partnership_auto_settle_log'
const TZ = 'Asia/Shanghai'

let workerTimer = null
let running = false

function shanghaiParts(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date)
  const get = (type) => Number(parts.find((p) => p.type === type)?.value || 0)
  const year = get('year')
  const month = get('month')
  return {
    year,
    month,
    day: get('day'),
    yearMonth: `${year}-${String(month).padStart(2, '0')}`,
  }
}

function previousMonthInShanghai() {
  const { year, month } = shanghaiParts()
  if (month === 1) return `${year - 1}-12`
  return `${year}-${String(month - 1).padStart(2, '0')}`
}

async function getAutoSettleLog() {
  const row = await queryOne('SELECT setting_value FROM site_settings WHERE setting_key = ?', [SETTING_KEY])
  if (!row?.setting_value) return null
  try {
    return JSON.parse(row.setting_value)
  } catch {
    return null
  }
}

async function saveAutoSettleLog(payload) {
  const json = JSON.stringify(payload)
  const existing = await queryOne('SELECT setting_key FROM site_settings WHERE setting_key = ?', [SETTING_KEY])
  if (existing) {
    await execute('UPDATE site_settings SET setting_value = ? WHERE setting_key = ?', [json, SETTING_KEY])
  } else {
    await execute('INSERT INTO site_settings (setting_key, setting_value) VALUES (?, ?)', [SETTING_KEY, json])
  }
}

/**
 * 每月指定日（默认 10 号，上海时区）自动发放上月合营佣金。
 * 与后台手动发放共用同一套幂等逻辑，已发过的代理会自动跳过。
 */
export async function runAutoPartnershipSettlementIfDue({ force = false } = {}) {
  const { autoSettleEnabled, autoSettleDay } = config.partnership
  if (!autoSettleEnabled && !force) {
    return { skipped: true, reason: 'disabled' }
  }
  if (running) {
    return { skipped: true, reason: 'in_progress' }
  }

  const now = shanghaiParts()
  const targetMonth = previousMonthInShanghai()
  const autoRunKey = `${now.year}-${String(now.month).padStart(2, '0')}-${String(autoSettleDay).padStart(2, '0')}`
  const lastLog = await getAutoSettleLog()

  if (!force && now.day !== autoSettleDay) {
    return { skipped: true, reason: 'not_settle_day', day: now.day, settleDay: autoSettleDay }
  }
  if (!force && lastLog?.autoRunKey === autoRunKey) {
    return { skipped: true, reason: 'already_ran', autoRunKey, lastRunAt: lastLog.lastRunAt }
  }

  running = true
  try {
    console.log(`[partnership-settle] auto batch starting for ${targetMonth} (Shanghai ${now.year}-${now.month}-${now.day})`)
    const batch = await settleAllPartnerships(targetMonth)
    const log = {
      autoRunKey,
      lastSettleMonth: targetMonth,
      lastRunAt: new Date().toISOString(),
      trigger: force ? 'manual_force' : 'auto',
      summary: batch.summary,
    }
    if (!force) await saveAutoSettleLog(log)
    console.log('[partnership-settle] auto batch done', batch.summary)
    return { skipped: false, month: targetMonth, ...batch }
  } catch (err) {
    console.error('[partnership-settle] auto batch failed:', err?.message || err)
    throw err
  } finally {
    running = false
  }
}

export function startPartnershipSettlementWorker() {
  if (workerTimer) return
  const { autoSettleEnabled, autoSettleDay, autoSettleCheckMs } = config.partnership
  if (!autoSettleEnabled) {
    console.log('[partnership-settle] auto worker disabled (PARTNERSHIP_AUTO_SETTLE=false)')
    return
  }

  const tick = () => {
    runAutoPartnershipSettlementIfDue().catch((err) => {
      console.warn('[partnership-settle] worker tick', err?.message || err)
    })
  }

  tick()
  workerTimer = setInterval(tick, autoSettleCheckMs)
  if (typeof workerTimer.unref === 'function') workerTimer.unref()
  console.log(`[partnership-settle] auto worker started (day ${autoSettleDay}, TZ ${TZ}, check every ${Math.round(autoSettleCheckMs / 60000)}m)`)
}

export { previousMonthInShanghai, shanghaiParts, currentYearMonth, previousYearMonth }
