/**
 * 在宝塔服务器上运行: node scripts/diagnose-game-api.mjs
 * 检查星汇游戏 API 连通性与虎虎生财启动
 */
import crypto from 'node:crypto'
import { config } from '../config.mjs'
import { launchGameUrl, leyPost } from '../services/game.mjs'

const { enabled, baseUrl, account, apiKey, currency } = config.gameApi

console.log('=== 游戏 API 诊断 ===')
console.log('enabled:', enabled)
console.log('baseUrl:', baseUrl)
console.log('account:', account)
console.log('apiKey:', apiKey ? `${apiKey.slice(0, 4)}****` : '(空)')
console.log('currency:', currency)
if (currency === 'USDT') {
  console.warn('\n⚠️  星汇无 USDT 游戏线路，请将 GAME_API_CURRENCY 改为 USD（与 USDT 1:1）')
}

if (!enabled) {
  console.error('\n❌ GAME_API_ENABLED 未设为 true')
  process.exit(1)
}
if (!account || !apiKey) {
  console.error('\n❌ 请在 backend/.env 配置 GAME_API_SN 和 GAME_API_SECRET')
  process.exit(1)
}

console.log('\n[1] 测试接口列表 /ley/api_code/list ...')
const list = await leyPost('api_code/list', { currency, pageSize: 5 })
if (!list || Number(list.Code) !== 0) {
  const msg = list?.Message || String(list || '无响应')
  console.error('❌ 失败:', msg)
  const m = String(msg).match(/未授权IP[：:]\s*([\d.]+)/)
  if (m) {
    console.error(`\n→ 请在星汇后台「IP白名单」点「新增 IP」添加: ${m[1]}`)
    console.error('  Clash 每次换节点 IP 都会变，建议固定节点或把后端部署到 121.43.26.214')
  } else {
    console.error('\n常见原因:')
    console.error('  - 服务器出口 IP 未加入星汇后台白名单')
    console.error('  - 本机 Clash/代理 DNS 或出口 IP 不稳定')
    console.error('  - GAME_API_SN / GAME_API_SECRET 填写错误')
  }
  process.exit(1)
}
console.log('✅ 成功, 接口数:', list.Data?.total_count ?? '?')

const testUser = `diag_${Date.now()}`
console.log('\n[2] 测试启动虎虎生财 (gameCode=126) ...')
const result = await launchGameUrl(testUser, {
  gameId: 'fortune-tiger',
  provider: 'pg',
  gameCode: '126',
  gameType: '3',
})
if (result.error) {
  console.error('❌ 启动失败:', result.error)
  const m = String(result.error).match(/未授权IP[：:]\s*([\d.]+)/)
  if (m) {
    console.error(`\n→ 请在星汇后台「IP白名单」新增: ${m[1]}`)
    console.error('  （这是本机 Clash 调用 API 的出口 IP，会变；长期请把后端部署到 121.43.26.214）')
  }
  process.exit(1)
}
console.log('✅ 启动成功, URL:', result.url?.slice(0, 80) + '...')

console.log('\n全部通过。若前台仍报错，请 pm2 restart 并重新 npm run build 前端。')
