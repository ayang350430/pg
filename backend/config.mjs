import dotenv from 'dotenv'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
dotenv.config({ path: path.join(__dirname, '../.env') })
dotenv.config({ path: path.join(__dirname, '.env') })

export const config = {
  payment: {
    address: process.env.PAYMENT_ADDRESS || 'TFiaFE4nyuefTDVwzxjUemgtPpgaZqnPHH',
    network: 'TRC20',
    currency: 'USDT',
    usdtContract: 'TR7NHqjeKQxGTCi8q8ZYQ4fT2TrP4vJm',
    brlPerUsdt: Number(process.env.BRL_PER_USDT || 5.5),
    minDepositBrl: 10,
    minWithdrawBrl: 20,
    orderExpireMinutes: 30,
    pollIntervalMs: Number(process.env.PAYMENT_POLL_MS || 30000),
  },
  adminKey: process.env.ADMIN_KEY || 'pg-baxi-admin',
  /** 未改默认密钥时，禁用仅靠 x-admin-key 的遗留管理接口 */
  adminKeyIsWeak: !process.env.ADMIN_KEY || process.env.ADMIN_KEY === 'pg-baxi-admin',
  gameApi: {
    enabled: process.env.GAME_API_ENABLED === 'true',
    baseUrl: (process.env.GAME_API_BASE || 'https://ap.xh-api.com').replace(/\/$/, ''),
    account: process.env.GAME_API_SN || '',
    apiKey: process.env.GAME_API_SECRET || '',
    currency: process.env.GAME_API_CURRENCY || 'USD',
    defaultApiCode: process.env.GAME_API_CODE || 'PGS',
    /** 逗号分隔，sync:games 默认同步的 api_code（星汇 S 线路） */
    syncCodes: (process.env.GAME_API_CODES || 'PGS,FCS,PPS,CQ9S,JDBS,JILIS,WGS,AGS')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
    /** 本机 Clash 等代理，如 http://127.0.0.1:7897；留空则自动检测 loopback DNS */
    proxy: process.env.GAME_API_PROXY || '',
    /** 启动游戏时传给星汇的玩家 IP；本地 Clash 出口 IP 会变，建议填已加白名单的固定 IP（如宝塔服务器 IP） */
    launchIp: process.env.GAME_LAUNCH_IP || '',
  },
  merchantApi: {
    baseUrl: (process.env.MERCHANT_API_BASE || 'https://api.xinghui.bet').replace(/\/$/, ''),
    /** 星汇商户后台登录后的 Bearer Token（浏览器 Network 里复制） */
    token: process.env.MERCHANT_API_TOKEN || '',
    /** 自动登录：Token 失效时用商户账号重新获取 */
    loginAccount: process.env.MERCHANT_LOGIN_ACCOUNT || '',
    loginPassword: process.env.MERCHANT_LOGIN_PASSWORD || '',
    /** 星汇 login_v2 固定 sign（与账号密码绑定，浏览器登录请求里复制） */
    loginSign: process.env.MERCHANT_LOGIN_SIGN || '',
    /** 可选：完整 Cookie 字符串 */
    cookie: process.env.MERCHANT_API_COOKIE || '',
    proxy: process.env.MERCHANT_API_PROXY || process.env.GAME_API_PROXY || '',
    /** username | id — 调用 edit_rtp_v2 时路径上的会员标识 */
    memberKey: (process.env.MERCHANT_RTP_MEMBER_KEY || 'username').toLowerCase(),
  },
  mysql: {
    host: process.env.MYSQL_HOST || '127.0.0.1',
    port: Number(process.env.MYSQL_PORT || 3306),
    user: process.env.MYSQL_USER || 'root',
    password: process.env.MYSQL_PASSWORD || '',
    database: process.env.MYSQL_DATABASE || 'pg_baxi',
  },
  partnership: {
    /** 设为 false 关闭每月自动月结 */
    autoSettleEnabled: process.env.PARTNERSHIP_AUTO_SETTLE !== 'false',
    /** 每月几号自动发放上月佣金（上海时区） */
    autoSettleDay: Number(process.env.PARTNERSHIP_AUTO_SETTLE_DAY || 10),
    /** 检查间隔，默认每小时 */
    autoSettleCheckMs: Number(process.env.PARTNERSHIP_AUTO_SETTLE_CHECK_MS || 3600000),
  },
  /** 对外站点根 URL（邀请链接等；生产环境务必配置） */
  publicSiteUrl: (process.env.PUBLIC_SITE_URL || '').trim().replace(/\/$/, ''),
}
