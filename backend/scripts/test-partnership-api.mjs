/**
 * 合营大厅接口 QA 脚本
 * 用法: node backend/scripts/test-partnership-api.mjs
 */
import { getReferralTeam } from '../services/referral.mjs'
import { getPartnershipSettings, getCachedPartnershipSettings } from '../services/partnershipSettings.mjs'
import { resolveCommissionTier, computeMonthlyCommission } from '../services/partnershipCommission.mjs'
import { findUserByUsername } from '../services/users.mjs'

const BASE = process.env.API_BASE || 'http://127.0.0.1:8080/api'
const DEMO_USER = process.env.TEST_USER || 'demo'
const DEMO_PASS = process.env.TEST_PASS || '123456'

const results = []

function record(id, scenario, pass, evidence) {
  results.push({ id, scenario, pass, evidence })
  const mark = pass ? 'PASS' : 'FAIL'
  console.log(`[${mark}] ${id} ${scenario}`)
  if (evidence) console.log(`       ${evidence}`)
}

async function httpJson(method, path, body, token) {
  const headers = { 'Content-Type': 'application/json' }
  if (token) headers.Authorization = `Bearer ${token}`
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  })
  const json = await res.json().catch(() => ({}))
  return { status: res.status, json }
}

async function login() {
  const { status, json } = await httpJson('POST', '/auth/login', {
    username: DEMO_USER,
    password: DEMO_PASS,
  })
  if (status !== 200 || !json.ok || !json.token) {
    throw new Error(`登录失败: ${json.message || status}`)
  }
  return json.token
}

function assertTeamShape(team) {
  const required = ['root', 'earnings', 'summary', 'tier1', 'tier2', 'tier3', 'partnershipConfig']
  for (const key of required) {
    if (!team || team[key] === undefined) return `缺少字段 ${key}`
  }
  if (!Array.isArray(team.partnershipConfig?.tiers) || !team.partnershipConfig.tiers.length) {
    return 'partnershipConfig.tiers 为空'
  }
  return null
}

async function main() {
  console.log('=== 合营大厅接口 QA ===\n')

  // A: 公开配置
  const cfgRes = await httpJson('GET', '/partnership/config')
  const cfgOk = cfgRes.status === 200 && cfgRes.json.ok && cfgRes.json.data?.tiers?.length > 0
  record('A', 'GET /partnership/config 返回档位表', cfgOk,
    cfgOk ? `range=${cfgRes.json.data.commissionRateRange}, tiers=${cfgRes.json.data.tiers.length}` : JSON.stringify(cfgRes.json))

  // B: 未登录访问 team
  const unauth = await httpJson('GET', '/referral/team')
  record('B', '未登录 GET /referral/team 应 401', unauth.status === 401, `status=${unauth.status}`)

  let token
  try {
    token = await login()
    record('C', 'demo 登录', true, `token=${token.slice(0, 8)}…`)
  } catch (e) {
    record('C', 'demo 登录', false, e.message)
    printReport('需修后复测')
    process.exit(1)
  }

  // D: referral link
  const linkRes = await httpJson('GET', '/referral/link', null, token)
  record('D', 'GET /referral/link', linkRes.json.ok && linkRes.json.data?.link,
    linkRes.json.data?.link || linkRes.json.message)

  // E: referral team HTTP
  const teamRes = await httpJson('GET', '/referral/team', null, token)
  const team = teamRes.json.data
  const shapeErr = assertTeamShape(team)
  record('E', 'GET /referral/team 结构完整', teamRes.json.ok && !shapeErr, shapeErr || `summary.count=${team.summary?.count}`)

  // F: 服务层与 HTTP 一致
  const demoUser = await findUserByUsername(DEMO_USER)
  const directTeam = await getReferralTeam(demoUser.id)
  const httpCount = team?.summary?.count ?? -1
  const svcCount = directTeam?.summary?.count ?? -2
  record('F', 'HTTP 与 getReferralTeam 团队人数一致', httpCount === svcCount,
    `http=${httpCount} service=${svcCount}`)

  // G: 有下级时佣金字段
  const hasDownline = (team?.summary?.count || 0) > 0
  const earnings = team?.earnings || {}
  const cfg = getCachedPartnershipSettings()
  const expectedTier = resolveCommissionTier(
    earnings.netProfit ?? earnings.finance?.netProfit,
    earnings.activeMembers,
  )
  const tierMatch = Number(earnings.commissionRatePct) === Number(expectedTier.rate)
  record('G', 'commissionRatePct 与配置档位计算一致', !hasDownline || tierMatch,
    hasDownline
      ? `api=${earnings.commissionRatePct}% calc=${expectedTier.rate}% net=${earnings.netProfit} active=${earnings.activeMembers}`
      : '无下级，跳过')

  // H: 有效会员与预估佣金
  const est = Number(earnings.totalCommissionEst ?? 0)
  const payout = computeMonthlyCommission(
    earnings.netProfit ?? earnings.finance?.netProfit ?? 0,
    earnings.lastMonthBalance ?? earnings.finance?.lastMonthBalance ?? 0,
    expectedTier.rate,
    earnings.activeMembers ?? 0,
  )
  const estMatch = Math.abs(est - payout.commission) < 0.01
  record('H', 'totalCommissionEst 与公式一致', !hasDownline || estMatch,
    hasDownline ? `api=${est} calc=${payout.commission}` : '无下级，跳过')

  // I: partnershipConfig 与 DB 配置一致
  const dbCfg = await getPartnershipSettings()
  const apiTier0 = team?.partnershipConfig?.tiers?.[0]?.rate
  const dbTier0 = dbCfg.tiers?.[0]?.rate
  record('I', 'team.partnershipConfig 与 DB 档位一致', apiTier0 === dbTier0,
    `api tier0=${apiTier0}% db tier0=${dbTier0}%`)

  // J: 下级 monthRecharge / monthBet 字段
  const members = [
    ...(team?.tier1?.members || []),
    ...(team?.tier2?.members || []),
    ...(team?.tier3?.members || []),
  ]
  const hasMonthFields = members.length === 0 || members.every((m) => (
    m.monthRecharge !== undefined && m.monthBet !== undefined
  ))
  record('J', '成员含 monthRecharge/monthBet', hasMonthFields,
    members.length ? `members=${members.length} sample=${JSON.stringify(members[0])}` : '无成员')

  // K: 配置档位表首档 rate 与 hall 展示区间一致
  const range = team?.partnershipConfig?.commissionRateRange || ''
  const minRate = team?.partnershipConfig?.tiers?.[0]?.rate
  const rangeOk = !minRate || range.startsWith(`${minRate}%`)
  record('K', 'commissionRateRange 与首档 rate 一致', rangeOk, `range=${range}`)

  printReport(hasDownline ? '基本可测' : '需先 seed 下级数据')
}

function printReport(verdict) {
  const failed = results.filter((r) => !r.pass)
  console.log('\n=== 测试结论 ===')
  console.log(failed.length ? `需修后复测（${failed.length} 项失败）` : verdict)

  console.log('\n| ID | 场景 | 结果 |')
  console.log('|----|------|------|')
  for (const r of results) {
    console.log(`| ${r.id} | ${r.scenario} | ${r.pass ? 'PASS' : 'FAIL'} |`)
  }

  if (failed.length) {
    console.log('\n### 失败详情')
    for (const r of failed) {
      console.log(`- ${r.id}: ${r.evidence}`)
    }
  }

  console.log('\n团队快照:')
  const team = results.find((r) => r.id === 'E')
  process.exit(failed.length ? 1 : 0)
}

main().catch((e) => {
  console.error('QA 脚本异常:', e)
  process.exit(1)
})
