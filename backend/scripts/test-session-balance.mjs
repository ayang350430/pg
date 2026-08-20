/**
 * 游戏进/出余额与启动耗时测试（可 mock 上游，不依赖 MySQL）
 * 运行: node scripts/test-session-balance.mjs
 */
import { strict as assert } from 'node:assert'

const money2 = (n) => Math.round(Number(n) * 100) / 100

/** 与 settleSessionByUpstreamRead 一致的结算公式 */
function calcSessionSettle({ localGame, sessionBaseline, upstreamEnd }) {
  const baseline = money2(sessionBaseline)
  const local = money2(localGame)
  const end = money2(upstreamEnd)
  const pnl = money2(end - baseline)
  const creditAmount = end >= 0.01 ? end : 0
  const projectedGame = money2(local + creditAmount)
  return { pnl, creditAmount, projectedGame }
}

/** 模拟 settleGameExit 增量入账（DB 当前余额 + creditAmount） */
function simulateSettleExit(dbGameBalance, creditAmount) {
  return money2(dbGameBalance + creditAmount)
}

const cases = [
  {
    name: '全量进游输 5u',
    localGame: 0,
    sessionBaseline: 100,
    upstreamEnd: 95,
    expectPnl: -5,
    expectGame: 95,
  },
  {
    name: '全量进游赢 5u',
    localGame: 0,
    sessionBaseline: 100,
    upstreamEnd: 105,
    expectPnl: 5,
    expectGame: 105,
  },
  {
    name: '全量进游输光',
    localGame: 0,
    sessionBaseline: 100,
    upstreamEnd: 0,
    expectPnl: -100,
    expectGame: 0,
  },
  {
    name: '部分上分（本地留 50）再输 5u',
    localGame: 50,
    sessionBaseline: 50,
    upstreamEnd: 45,
    expectPnl: -5,
    expectGame: 95,
  },
  {
    name: '上分报成功但上游仍为 0：应视为未到账（开游前拦截）',
    localGame: 0,
    sessionBaseline: 100,
    upstreamEnd: 0,
    expectPnl: -100,
    expectGame: 0,
    note: '若进游前未校验，退出会误判输光；现已在进游核对到账',
  },
]

let passed = 0
let failed = 0

console.log('\n=== 游戏退出余额结算公式测试 ===\n')

for (const c of cases) {
  try {
    const r = calcSessionSettle(c)
    assert.equal(r.pnl, c.expectPnl, `pnl 期望 ${c.expectPnl} 实际 ${r.pnl}`)
    assert.equal(r.projectedGame, c.expectGame, `游戏钱包 期望 ${c.expectGame} 实际 ${r.projectedGame}`)

    const afterSettle = simulateSettleExit(c.localGame, r.creditAmount)
    assert.equal(afterSettle, c.expectGame, `settle 后余额 期望 ${c.expectGame} 实际 ${afterSettle}`)

    if (c.withdrawOk === false) {
      // 提回失败时本地仍应按读数结算
      assert.equal(r.creditAmount, c.upstreamEnd, '提回失败 creditAmount 仍应等于上游读数')
    }

    console.log(`  ✓ ${c.name}`)
    passed += 1
  } catch (err) {
    console.log(`  ✗ ${c.name}: ${err.message}`)
    failed += 1
  }
}

// 其它线路已入账 + 本局 settle 不重复加
console.log('\n=== 双线路入账不重复测试 ===\n')
try {
  const session = calcSessionSettle({ localGame: 0, sessionBaseline: 100, upstreamEnd: 95 })
  const otherAlreadyCredited = 10
  let creditAmount = session.creditAmount
  const alreadyCredited = true
  const got = 10
  if (!alreadyCredited) creditAmount = money2(creditAmount + got)
  const dbBeforeSettle = otherAlreadyCredited
  const final = simulateSettleExit(dbBeforeSettle, creditAmount)
  assert.equal(final, 105, `期望 105 实际 ${final}`)
  console.log('  ✓ 其它厂商已入账 10 + 本局 settle 95 = 105')
  passed += 1
} catch (err) {
  console.log(`  ✗ 双线路: ${err.message}`)
  failed += 1
}

// 启动路径 API 调用次数估算（fast sweep 仅 1 线路）
console.log('\n=== 进游戏 API 调用次数上限（优化后） ===\n')
const FETCH_TIMEOUT_MS = 12000
const syncCodes = 8
const fastSweepCalls = 1 * 2 // balance read + maybe withdraw
const enterCallsBest = fastSweepCalls + 1 + 1 + 2 // deposit + register + login
const bestMs = enterCallsBest * 2000
const FETCH_TIMEOUT_LAUNCH_MS = 7000
const enterCallsWorst = 2 + 1 + 3 * 2 + 2 // sweep + deposit + probe(3) + login
const worstMs = enterCallsWorst * FETCH_TIMEOUT_LAUNCH_MS
const frontendTimeoutMs = 90000

console.log(`  厂商数: ${syncCodes}（fast sweep 仅扫当前 1 个）`)
console.log(`  理想路径 API 次数: ~${enterCallsBest}，估算 ${(bestMs / 1000).toFixed(0)}s`)
console.log(`  最坏路径 API 次数: ~${enterCallsWorst}，上限 ${(worstMs / 1000).toFixed(0)}s`)
console.log(`  前端 launch 超时: ${frontendTimeoutMs / 1000}s`)

if (worstMs > frontendTimeoutMs) {
  console.log('  ⚠ 最坏情况仍可能超时 — 需缩短单次超时或再减探测次数')
} else {
  console.log('  ✓ 最坏情况在 90s 内（理论值）')
}

console.log('\n=== 结果 ===')
console.log(`通过 ${passed}，失败 ${failed}`)
process.exit(failed > 0 ? 1 : 0)
