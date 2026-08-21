import { query, queryOne } from '../../db.mjs'
import { countDepositOrders } from '../payment.mjs'

const MAX_DAYS = 90
const DEFAULT_DAYS = 14
const YMD = /^\d{4}-\d{2}-\d{2}$/

function shanghaiYmd(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date)
}

function parseYmd(raw) {
  const s = String(raw || '').slice(0, 10)
  return YMD.test(s) ? s : ''
}

function addDays(ymd, days) {
  const t = new Date(`${ymd}T12:00:00+08:00`).getTime() + days * 86400000
  return shanghaiYmd(new Date(t))
}

function daySpan(from, to) {
  const a = new Date(`${from}T12:00:00+08:00`).getTime()
  const b = new Date(`${to}T12:00:00+08:00`).getTime()
  return Math.floor((b - a) / 86400000) + 1
}

export function resolveDashboardRange(params = {}) {
  const today = shanghaiYmd()
  let from = parseYmd(params.from) || addDays(today, -(DEFAULT_DAYS - 1))
  let to = parseYmd(params.to) || today
  if (from > to) {
    const tmp = from
    from = to
    to = tmp
  }
  if (daySpan(from, to) > MAX_DAYS) from = addDays(to, -(MAX_DAYS - 1))
  return { from, to, today }
}

function fillDailySeries(rows, from, to) {
  const map = new Map()
  for (const row of rows) {
    const key = String(row.day || '').slice(0, 10)
    if (key) map.set(key, Number(row.n) || 0)
  }
  const series = []
  let cursor = from
  while (cursor <= to) {
    series.push({ day: cursor, count: map.get(cursor) || 0 })
    cursor = addDays(cursor, 1)
  }
  return series
}

export async function getAdminDashboard(params = {}) {
  const { from, to, today } = resolveDashboardRange(params)

  const [totals, todayRow, dailyRows, pendingCount] = await Promise.all([
    queryOne(`
      SELECT COUNT(*) AS userCount,
             COALESCE(SUM(total_recharge), 0) AS totalRecharge
      FROM users
    `),
    queryOne(`
      SELECT COUNT(*) AS n
      FROM users
      WHERE DATE(created_at) = CURDATE()
    `),
    query(`
      SELECT DATE_FORMAT(created_at, '%Y-%m-%d') AS day, COUNT(*) AS n
      FROM users
      WHERE created_at >= ? AND created_at <= ?
      GROUP BY DATE_FORMAT(created_at, '%Y-%m-%d')
      ORDER BY day ASC
    `, [`${from} 00:00:00`, `${to} 23:59:59`]),
    countDepositOrders({ status: 'pending' }),
  ])

  const dailySignups = fillDailySeries(dailyRows, from, to)
  const todaySignups = Number(todayRow?.n) || 0

  return {
    userCount: Number(totals?.userCount) || 0,
    totalRecharge: Number(totals?.totalRecharge) || 0,
    todaySignups,
    pendingDeposits: Number(pendingCount) || 0,
    from,
    to,
    today,
    dailySignups,
  }
}
