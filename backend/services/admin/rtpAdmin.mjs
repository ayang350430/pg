import crypto from 'node:crypto'
import { config } from '../../config.mjs'
import { resolveUserGameCurrency } from '../gameCurrency.mjs'
import { findUser, markUserUpstreamReady } from '../users.mjs'
import {
  RTP_API_CODES,
  getMemberRtp,
  getMemberRtpAll,
  setMemberRtp,
  listMerchantMembers,
  validateRtpValue,
  isNeverLoggedRtpError,
} from '../merchantRtp.mjs'

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

/** @type {Map<string, object>} */
const batchJobs = new Map()
const BATCH_JOB_TTL_MS = 60 * 60 * 1000
let batchQueue = Promise.resolve()

function pruneBatchJobs() {
  const cutoff = Date.now() - BATCH_JOB_TTL_MS
  for (const [id, job] of batchJobs.entries()) {
    if ((job.finishedAt || job.createdAt || 0) < cutoff) batchJobs.delete(id)
  }
}

function publicBatchJob(job) {
  if (!job) return null
  return {
    jobId: job.id,
    status: job.status,
    async: true,
    rtp: job.rtp,
    apiCodes: job.apiCodes,
    message: job.message || '',
    progress: job.progress,
    summary: job.summary || null,
    users: job.users || [],
    createdAt: job.createdAt,
    startedAt: job.startedAt || null,
    finishedAt: job.finishedAt || null,
  }
}

function gameApiReady() {
  return !!(
    config.gameApi?.enabled
    && String(config.gameApi?.account || '').trim()
    && String(config.gameApi?.apiKey || '').trim()
  )
}

export async function lookupUserMerchantMember(userId) {
  const user = await findUser(userId)
  if (!user) return { ok: false, message: '用户不存在' }
  return {
    ok: false,
    message: '已取消星汇会员 ID 查询，返奖直接走游戏 API',
    user: { id: user.id, username: user.username, upstreamReady: !!user.upstreamReady },
    upstreamReady: !!user.upstreamReady,
    candidates: [],
    canControlRtp: gameApiReady(),
  }
}

export async function searchMerchantMembers({ page, size, username }) {
  return listMerchantMembers({ page, size, username })
}

export async function getUserRtpPanel(userId) {
  const user = await findUser(userId)
  if (!user) return { ok: false, message: '用户不存在' }

  const currency = await resolveUserGameCurrency(user)
  const canControlRtp = gameApiReady()
  const rows = canControlRtp
    ? await getMemberRtpAll(user.username, user.id, RTP_API_CODES, undefined, { currency })
    : RTP_API_CODES.map((apiCode) => ({
      apiCode,
      rtp: 0,
      error: '游戏接口未启用或未配置 GAME_API_SN / GAME_API_SECRET',
    }))

  if (canControlRtp && rows.some((r) => !r.error)) {
    await markUserUpstreamReady(user.id)
  }

  return {
    ok: true,
    user: { id: user.id, username: user.username, upstreamReady: !!user.upstreamReady },
    merchantKey: '',
    merchantMember: null,
    merchantCandidates: [],
    merchantLookup: { source: 'none', message: '' },
    upstreamReady: !!user.upstreamReady,
    canControlRtp,
    currency,
    interfaces: rows,
    codes: RTP_API_CODES,
  }
}

export async function fetchUserRtp(userId, apiCode) {
  const user = await findUser(userId)
  if (!user) return { ok: false, message: '用户不存在' }

  const code = String(apiCode || '').trim().toUpperCase()
  if (!RTP_API_CODES.includes(code)) return { ok: false, message: '不支持的接口' }
  if (!gameApiReady()) return { ok: false, message: '游戏接口未启用或未配置' }

  const currency = await resolveUserGameCurrency(user)
  const res = await getMemberRtp(code, user.username, user.id, undefined, { currency })
  if (!res.ok) return res
  await markUserUpstreamReady(user.id)
  return { ok: true, apiCode: code, rtp: res.rtp }
}

export async function saveUserRtp(userId, apiCode, rtp) {
  const user = await findUser(userId)
  if (!user) return { ok: false, message: '用户不存在' }

  const code = String(apiCode || '').trim().toUpperCase()
  if (!RTP_API_CODES.includes(code)) return { ok: false, message: '不支持的接口' }
  if (!gameApiReady()) return { ok: false, message: '游戏接口未启用或未配置' }

  const currency = await resolveUserGameCurrency(user)
  const res = await setMemberRtp(code, user.username, user.id, rtp, undefined, { currency })
  if (res.ok) await markUserUpstreamReady(user.id)
  return res
}

async function executeBatchSaveUserRtp(job, { ids, codes, rtp }) {
  const results = []
  let doneUsers = 0
  for (const userId of ids) {
    const user = await findUser(userId)
    if (!user) {
      results.push({ userId, ok: false, message: '用户不存在' })
      doneUsers += 1
      job.progress = { usersDone: doneUsers, usersTotal: ids.length, tasksDone: results.filter((r) => r.apiCode).length, tasksTotal: ids.length * codes.length }
      continue
    }

    const currency = await resolveUserGameCurrency(user)

    for (const apiCode of codes) {
      try {
        const res = await setMemberRtp(apiCode, user.username, user.id, rtp, undefined, { currency })
        if (res.ok) await markUserUpstreamReady(user.id)
        const neverLoggedIn = !!res.neverLoggedIn || isNeverLoggedRtpError(res.message || '')
        results.push({
          userId,
          username: user.username,
          apiCode,
          ok: !!res.ok,
          rtp: res.rtp,
          // 未进过该厂商：不算失败，按跳过处理（进过 PG 只对 PG Soft 生效）
          neverLoggedIn,
          skipped: neverLoggedIn,
          message: res.message || '',
        })
      } catch (err) {
        results.push({
          userId,
          username: user.username,
          apiCode,
          ok: false,
          neverLoggedIn: false,
          skipped: false,
          message: err?.message || String(err),
        })
      }
      job.progress = {
        usersDone: doneUsers,
        usersTotal: ids.length,
        tasksDone: results.filter((r) => r.apiCode).length,
        tasksTotal: ids.length * codes.length,
      }
      await sleep(80)
    }
    doneUsers += 1
    job.progress = {
      usersDone: doneUsers,
      usersTotal: ids.length,
      tasksDone: results.filter((r) => r.apiCode).length,
      tasksTotal: ids.length * codes.length,
    }
  }

  const userResults = []
  const byUser = new Map()
  for (const row of results) {
    if (!byUser.has(row.userId)) byUser.set(row.userId, [])
    byUser.get(row.userId).push(row)
  }
  for (const [userId, rows] of byUser) {
    const vendorRows = rows.filter((r) => r.apiCode)
    const okRows = vendorRows.filter((r) => r.ok)
    const softRows = vendorRows.filter((r) => !r.ok && (r.skipped || r.neverLoggedIn))
    const hardRows = vendorRows.filter((r) => !r.ok && !r.skipped && !r.neverLoggedIn)
    const userMissing = !vendorRows.length && rows.some((r) => !r.ok)
    // 有任意厂商保存成功且无硬错误 → 成功（未进过的厂商记跳过）
    const ok = !userMissing && hardRows.length === 0 && okRows.length > 0
    const skipped = !ok && hardRows.length === 0
    let message = ''
    if (ok) {
      message = `已保存 ${okRows.length} 个厂商`
      if (softRows.length) message += `，${softRows.length} 个未进过已跳过`
    } else if (skipped) {
      message = softRows.length
        ? '所选厂商均未进入过，无法设置'
        : (rows.find((r) => r.message)?.message || '已跳过')
    } else {
      message = hardRows.find((r) => r.message)?.message
        || (okRows.length ? `部分失败：成功 ${okRows.length}，失败 ${hardRows.length}` : '设置失败')
    }
    userResults.push({
      userId,
      username: rows[0]?.username || '',
      ok,
      skipped,
      saved: okRows.length,
      softSkipped: softRows.length,
      failed: hardRows.length,
      message,
    })
  }

  return {
    summary: {
      users: ids.length,
      saved: userResults.filter((r) => r.ok).length,
      skipped: userResults.filter((r) => r.skipped).length,
      partial: userResults.filter((r) => !r.ok && !r.skipped).length,
      vendorSoftSkipped: results.filter((r) => r.apiCode && (r.skipped || r.neverLoggedIn)).length,
      tasks: results.filter((r) => r.apiCode).length,
    },
    users: userResults,
    details: results,
  }
}

/** 提交群体返奖任务：立刻返回，后台串行执行 */
export function startBatchSaveUserRtp({ userIds = [], apiCodes, rtp } = {}) {
  pruneBatchJobs()

  const ids = [...new Set((userIds || []).map(Number).filter((id) => id > 0))]
  if (!ids.length) return { ok: false, message: '请选择至少一名用户' }
  if (!gameApiReady()) return { ok: false, message: '游戏接口未启用或未配置' }

  const check = validateRtpValue(rtp)
  if (!check.ok) return check

  const codes = (apiCodes?.length ? apiCodes : RTP_API_CODES)
    .map((c) => String(c).trim().toUpperCase())
    .filter((c) => RTP_API_CODES.includes(c))
  if (!codes.length) return { ok: false, message: '请选择至少一个厂商' }

  const id = crypto.randomBytes(8).toString('hex')
  const job = {
    id,
    status: 'queued',
    rtp: check.value,
    apiCodes: codes,
    message: `已提交后台执行：${ids.length} 人 × ${codes.length} 厂商`,
    progress: {
      usersDone: 0,
      usersTotal: ids.length,
      tasksDone: 0,
      tasksTotal: ids.length * codes.length,
    },
    summary: null,
    users: [],
    details: [],
    createdAt: Date.now(),
    startedAt: null,
    finishedAt: null,
  }
  batchJobs.set(id, job)

  batchQueue = batchQueue.then(async () => {
    const current = batchJobs.get(id)
    if (!current) return
    current.status = 'running'
    current.startedAt = Date.now()
    current.message = `后台执行中：0/${ids.length} 人`
    try {
      const result = await executeBatchSaveUserRtp(current, { ids, codes, rtp: check.value })
      current.status = 'done'
      current.summary = result.summary
      current.users = result.users
      current.details = result.details
      current.message = `完成：成功 ${result.summary.saved} 人，跳过 ${result.summary.skipped} 人，失败 ${result.summary.partial} 人`
        + (result.summary.vendorSoftSkipped
          ? `（其中 ${result.summary.vendorSoftSkipped} 个厂商因未进入过已自动跳过）`
          : '')
    } catch (err) {
      current.status = 'error'
      current.message = err?.message || String(err) || '批量返奖失败'
    } finally {
      current.finishedAt = Date.now()
    }
  }).catch((err) => {
    console.warn('[rtp-batch] queue error:', err?.message || err)
  })

  return {
    ok: true,
    async: true,
    jobId: id,
    ...publicBatchJob(job),
  }
}

export function getBatchRtpJob(jobId) {
  pruneBatchJobs()
  const job = batchJobs.get(String(jobId || '').trim())
  if (!job) return { ok: false, message: '任务不存在或已过期' }
  return { ok: true, ...publicBatchJob(job) }
}

/** 兼容旧同步调用（调试用） */
export async function batchSaveUserRtp(body = {}) {
  const started = startBatchSaveUserRtp(body)
  if (!started.ok) return started
  const jobId = started.jobId
  for (;;) {
    await sleep(300)
    const job = batchJobs.get(jobId)
    if (!job) return { ok: false, message: '任务丢失' }
    if (job.status === 'done') {
      return {
        ok: true,
        rtp: job.rtp,
        apiCodes: job.apiCodes,
        summary: job.summary,
        users: job.users,
        details: job.details,
      }
    }
    if (job.status === 'error') return { ok: false, message: job.message || '批量返奖失败' }
  }
}
