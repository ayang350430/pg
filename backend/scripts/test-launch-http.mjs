/**
 * HTTP 集成测试：登录 → 查余额 → 进游戏 → 退出 → 核对游戏钱包
 * 用法:
 *   TEST_API=https://pgwebde.com TEST_USER=xxx TEST_PASS=xxx node scripts/test-launch-http.mjs
 *   TEST_GAME_ID=pg-100  （可选，默认取列表第一个）
 */
const BASE = (process.env.TEST_API || 'http://localhost:8080').replace(/\/$/, '')
const USER = process.env.TEST_USER || ''
const PASS = process.env.TEST_PASS || ''
const GAME_ID = process.env.TEST_GAME_ID || ''

const money2 = (n) => Math.round(Number(n) * 100) / 100

async function req(method, path, { token, body, timeoutMs = 30000 } = {}) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const res = await fetch(`${BASE}${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body != null ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    })
    const data = await res.json().catch(() => ({}))
    return { status: res.status, data, ms: 0 }
  } finally {
    clearTimeout(timer)
  }
}

function fail(msg) {
  console.error(`\n✗ ${msg}`)
  process.exit(1)
}

async function main() {
  console.log(`\n=== HTTP 进/出游戏测试 ===`)
  console.log(`API: ${BASE}`)

  if (!USER || !PASS) {
    console.log('\n跳过：未设置 TEST_USER / TEST_PASS')
    console.log('示例: TEST_API=https://pgwebde.com TEST_USER=demo TEST_PASS=123456 node scripts/test-launch-http.mjs')
    process.exit(0)
  }

  const t0 = Date.now()
  const login = await req('POST', '/api/auth/login', { body: { username: USER, password: PASS } })
  if (!login.data?.ok) fail(`登录失败: ${login.data?.message || login.status}`)

  const token = login.data.token
  const beforeMain = money2(login.data.user?.balance ?? 0)
  const beforeGame = money2(login.data.user?.gameBalance ?? 0)
  console.log(`\n登录成功，主钱包 ${beforeMain}，游戏钱包 ${beforeGame}`)

  let gameId = GAME_ID
  if (!gameId) {
    const list = await req('GET', '/api/games/list?provider=pg', { token })
    gameId = list.data?.data?.[0]?.id
    if (!gameId) fail('无可用游戏')
  }
  console.log(`测试游戏: ${gameId}`)

  const launchStart = Date.now()
  let launch
  try {
    launch = await req('POST', '/api/games/launch', {
      token,
      body: { gameId, uniqueId: `test:ln:${Date.now()}` },
      timeoutMs: 95000,
    })
  } catch (err) {
    fail(`进游戏超时/失败: ${err.message}`)
  }
  const launchMs = Date.now() - launchStart
  console.log(`进游戏耗时: ${(launchMs / 1000).toFixed(1)}s`)

  if (!launch.data?.ok) fail(`进游戏失败: ${launch.data?.message}`)
  if (launchMs > 90000) fail(`进游戏超过 90s (${launchMs}ms)`)
  console.log(`✓ 进游戏成功，gameUrl 已返回`)

  const afterLaunch = money2(launch.data.data?.gameBalance ?? 0)
  console.log(`进游后游戏钱包（API）: ${afterLaunch}`)

  const exitStart = Date.now()
  const exit = await req('POST', '/api/games/exit', {
    token,
    body: { gameId, uniqueId: `test:ex:${Date.now()}`, quick: true },
    timeoutMs: 50000,
  })
  const exitMs = Date.now() - exitStart
  console.log(`退出耗时: ${(exitMs / 1000).toFixed(1)}s`)

  if (!exit.data?.ok) fail(`退出失败: ${exit.data?.message}`)

  const afterGame = money2(exit.data.data?.gameBalance ?? 0)
  const pnl = exit.data.data?.pnl
  const baseline = exit.data.data?.sessionBaseline
  console.log(`\n退出后游戏钱包: ${afterGame}`)
  console.log(`本局盈亏: ${pnl != null ? pnl : '—'}，进游锁定: ${baseline ?? '—'}`)
  console.log(`pendingRecovery: ${exit.data.data?.pendingRecovery}`)

  const bal = await req('GET', '/api/wallet/balance?sync=0', { token })
  const syncedGame = money2(bal.data?.data?.gameBalance ?? afterGame)
  if (Math.abs(syncedGame - afterGame) > 0.02) {
    fail(`退出后余额不一致: exit=${afterGame} balance=${syncedGame}`)
  }

  console.log(`\n✓ 全部通过（总耗时 ${((Date.now() - t0) / 1000).toFixed(1)}s）`)
}

main().catch((err) => fail(err.message))
