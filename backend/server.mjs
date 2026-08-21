import './services/adminLog.mjs'
import express from 'express'
import cors from 'cors'
import bcrypt from 'bcryptjs'
import { randomInt } from 'node:crypto'
import { pingDb } from './db.mjs'
import { config } from './config.mjs'
import { createToken, getUserIdByToken, revokeToken } from './services/tokens.mjs'
import { findUser, findUserByUsername, createUser, updateUser, publicUser, markUserUpstreamReady } from './services/users.mjs'
import { getVipLevel, getVipLevels } from './services/vip.mjs'
import { registerReferral, getReferralTeam } from './services/referral.mjs'
import {
  createDepositOrder,
  getDepositOrder,
  getPaymentInfo,
  completeDepositOrder,
  handleGlobalPayNotify,
  summarizeGlobalPayNotify,
  logGlobalPayCallback,
  ensureDepositNotifySchema,
  getTransactions,
  insertTransaction,
  findTransactionById,
  updateTransactionByOrder,
} from './services/payment.mjs'
import { pollIncomingPayments, startPaymentPoller } from './services/tron.mjs'
import {
  getWithdrawOrder,
  completeWithdrawOrder,
  rejectWithdrawOrder,
  isValidTronAddress,
} from './services/withdraw.mjs'
import {
  launchGameUrl,
  resolveLaunchIp,
  reconcileGameWallet,
  enterGameSession,
  exitGameSession,
  recoverAllProviders,
  normalizeApiCode,
} from './services/game.mjs'
import { scheduleUpstreamRecovery, startUpstreamRecoveryWorker, withUserMoneyLock, clearUpstreamRecovery } from './services/recoveryQueue.mjs'
import {
  transferToGame,
  transferToMain,
  applyGameSessionStart,
  settleGameExit,
  recoverAllLocal,
  createWithdrawWithDeduct,
  calcWithdrawableBalance,
  WalletError,
  refundWithdraw,
  sweepGameFractionToMain,
} from './services/wallet.mjs'
import {
  walletDisplaySnapshot,
  resolveUserGameCurrency,
  usdtToGameCurrency,
  formatLedgerAmount,
} from './services/gameCurrency.mjs'
import {
  ensureGameCurrencySettings,
  getGameCurrencySettings,
  toPublicGameLines,
  saveGameCurrencySettings,
  normalizeGameCurrency,
} from './services/gameCurrencySettings.mjs'
import { startGameCurrencyRateWorker } from './services/gameCurrencyRateSync.mjs'
import { startPartnershipSettlementWorker } from './services/partnershipSettlementWorker.mjs'
import { ensureTransferOutboxSchema } from './services/transferOutbox.mjs'
import { fetchProxiedImage } from './services/mediaProxy.mjs'
import { saveAvatarUpload, resolveAvatarPreset, listAvatarPresets } from './services/uploads.mjs'
import { buildRegisterInviteLink, resolvePublicSiteUrl } from './utils/publicSiteUrl.mjs'
import { parseGlobalPayNotifyRaw } from './services/globalPay.mjs'
import adminRouter from './routes/admin/index.mjs'
import { ensureTables, seedIfEmpty } from './services/dbBootstrap.mjs'
import { syncAdminPermissions } from './services/admin/syncPermissions.mjs'
import { ensureGamesSchema } from './services/admin/gamesSchema.mjs'
import { ensureSyncProviders, syncGamesFromUpstream, migrateGamesToSApiCodes } from './services/gameSync.mjs'
import { mirrorAllGameImages } from './services/gameImages.mjs'
import { ensureUserSchema } from './services/admin/usersAdmin.mjs'
import { ensureWalletSchema } from './services/wallet.mjs'
import { ensureActivitiesSchema } from './services/admin/activitiesAdmin.mjs'
import { ensureBannersSchema } from './services/admin/banners.mjs'
import { ensurePromoSchema } from './services/admin/promo.mjs'
import { ensurePartnershipSchema } from './services/partnershipSettlement.mjs'
import {
  getProviders,
  getBanners,
  getNotices,
  getGames,
  getGameCategories,
  getGameById,
  getRechargeOptions,
  getActivities,
  getActivityById,
  getCmsByType,
  getRebates,
  getBets,
  getBigWins,
  ensureDefaultBanners,
} from './services/content.mjs'
import {
  ensureLocaleSettings,
  getLocaleConfig,
  toPublicLocaleConfig,
} from './services/localeSettings.mjs'
import {
  ensureSupportSettings,
  getSupportConfig,
  toPublicSupportConfig,
} from './services/supportSettings.mjs'
import {
  ensureSupportChatSchema,
  getOrCreateUserSession,
  getUserOpenSession,
  getSessionById,
  getSessionMessages,
  postUserMessage,
  startSupportChatCleanupWorker,
} from './services/supportChat.mjs'
import { ensureAdminStaffSchema } from './services/admin/auth.mjs'
import {
  ensureHomeAnnouncementSettings,
  getHomeAnnouncementConfig,
  toPublicHomeAnnouncement,
} from './services/homeAnnouncement.mjs'
import { ensureMerchantApiSettings } from './services/merchantSettings.mjs'
import { ensurePaymentSettings } from './services/paymentSettings.mjs'
import {
  ensurePartnershipSettings,
  getPartnershipSettings,
  toPublicPartnershipConfig,
} from './services/partnershipSettings.mjs'
import { touchPresence, removePresence } from './services/presence.mjs'
import { mountFrontend } from './frontendStatic.mjs'

const app = express()
const PORT = 8080
const JSON_BODY_LIMIT = '10mb'

app.use(cors())
app.use((req, res, next) => {
  const url = String(req.originalUrl || req.url || '')
  if (!url.includes('/wallet/deposit/notify/globalpay')) return next()
  return express.raw({ type: () => true, limit: '256kb' })(req, res, (err) => {
    if (err) return next(err)
    const text = Buffer.isBuffer(req.body) ? req.body.toString('utf8') : String(req.body || '')
    req.rawBody = text
    req.body = parseGlobalPayNotifyRaw(text, req.headers['content-type'])
    next()
  })
})
app.use(express.json({
  limit: JSON_BODY_LIMIT,
  type: (req) => !String(req.originalUrl || req.url || '').includes('/wallet/deposit/notify/globalpay') && req.is('json'),
}))
app.use(express.urlencoded({
  extended: true,
  limit: JSON_BODY_LIMIT,
  type: (req) => !String(req.originalUrl || req.url || '').includes('/wallet/deposit/notify/globalpay') && req.is('urlencoded'),
}))
app.use('/api/admin', adminRouter)

function ok(data) {
  return { ok: true, data }
}

function fail(message, status = 400) {
  return { ok: false, message, status }
}

// 验证用户是否登录
async function authMiddleware(req, res, next) {
  try {
    const header = req.headers.authorization || ''
    const token = header.replace(/^Bearer\s+/i, '')
    const userId = await getUserIdByToken(token)
    if (!userId) return res.status(401).json(fail('未登录', 401))
    const user = await findUser(userId)
    if (!user) return res.status(401).json(fail('用户不存在', 401))
    if (user.enabled === false) return res.status(403).json(fail('账号已被封禁，请联系客服', 403))
    req.user = user
    req.token = token
    next()
  } catch (err) {
    next(err)
  }
}

// 验证用户是否登录，如果未登录则返回401
async function optionalAuth(req, _res, next) {
  try {
    const header = req.headers.authorization || ''
    const token = header.replace(/^Bearer\s+/i, '')
    const userId = await getUserIdByToken(token)
    if (userId) req.user = await findUser(userId) || null
    next()
  } catch (err) {
    next(err)
  }
}

// 验证用户是否是管理员（遗留 x-admin-key；默认弱密钥时直接拒绝）
function adminMiddleware(req, res, next) {
  if (config.adminKeyIsWeak) {
    return res.status(403).json(fail('请在服务器 .env 配置强 ADMIN_KEY 后再使用此接口', 403))
  }
  const key = req.headers['x-admin-key'] || req.body?.adminKey
  if (!key || key !== config.adminKey) return res.status(403).json(fail('无权限', 403))
  next()
}

// 获取用户今日提现统计
async function todayWithdrawStats(userId) {
  const txs = await getTransactions(userId)
  const now = new Date()
  const today = txs.filter((t) => {
    if (t.type !== 'withdraw') return false
    const d = new Date(t.createdAt)
    return d.toDateString() === now.toDateString()
  })
  return {
    count: today.length,
    total: today.reduce((s, t) => s + t.amount, 0),
  }
}

// 登录
app.post('/api/auth/login', async (req, res) => {
  const { username, password } = req.body || {}
  const user = await findUserByUsername(username)
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    return res.json(fail('用户名或密码错误'))
  }
  if (user.enabled === false) return res.json(fail('账号已被封禁，请联系客服'))
  const token = await createToken(user.id)
  res.json({ ok: true, token, user: await publicUser(user) })
})

// 注册
app.post('/api/auth/register', async (req, res) => {
  try {
    const { username, password, phone, invitationCode, firstName, lastName } = req.body || {}
    const name = String(username || '').trim()
    if (!name || !password) return res.json(fail('请填写用户名和密码'))
    if (name.length < 3) return res.json(fail('用户名至少3个字符'))
    if (String(password).length < 6) return res.json(fail('密码至少6位'))
    const phoneRaw = String(phone || '').trim()
    const phoneDigits = phoneRaw.replace(/\D/g, '')
    if (phoneDigits.length < 8) return res.json(fail('请填写有效手机号'))
    const givenName = String(firstName || '').trim()
    const familyName = String(lastName || '').trim()
    if (!givenName || !familyName) return res.json(fail('请填写名和姓'))
    if (await findUserByUsername(name)) return res.json(fail('用户名已存在'))

    const userId = Date.now() * 1000 + randomInt(100, 999)
    const inviteCode = `U${Date.now().toString(36).toUpperCase()}${randomInt(1000, 9999)}`
    // cost 8：2G 小机上约省 70ms+，安全性对前台账号仍够用
    const passwordHash = await bcrypt.hash(String(password), 8)

    const user = await createUser({
      id: userId,
      username: name,
      passwordHash,
      phone: phoneRaw,
      payerPhone: phoneRaw,
      payerFirstName: givenName,
      payerLastName: familyName,
      vipLevel: 0,
      memberSince: new Date().toISOString().slice(0, 10),
      balance: 0,
      gameBalance: 0,
      totalRecharge: 0,
      totalBet: 0,
      inviteCode,
      pixBound: false,
      upgradeBonusClaimed: [],
    })
    await registerReferral(user, String(invitationCode || '').trim())
    const token = await createToken(user.id)
    res.json({ ok: true, token, user: await publicUser(user) })
  } catch (err) {
    console.error('[auth/register]', err)
    const msg = String(err?.message || '')
    if (/duplicate|ER_DUP_ENTRY/i.test(msg)) {
      return res.json(fail('注册失败，请换一个用户名重试'))
    }
    return res.json(fail('注册失败，请稍后重试'))
  }
})

// 退出登录
app.post('/api/auth/logout', authMiddleware, async (req, res) => {
  await revokeToken(req.token)
  res.json(ok({}))
})

// 获取用户个人信息
app.get('/api/user/profile', authMiddleware, async (req, res) => {
  res.json(ok(await publicUser(req.user)))
})

app.post('/api/user/contact', authMiddleware, async (req, res) => {
  const phoneRaw = String(req.body?.phone || req.body?.payerPhone || '').trim()
  const phoneDigits = phoneRaw.replace(/\D/g, '')
  const firstName = String(req.body?.firstName || req.body?.payerFirstName || '').trim()
  const lastName = String(req.body?.lastName || req.body?.payerLastName || '').trim()
  if (phoneDigits.length < 8) return res.json(fail('请填写有效手机号'))
  if (!firstName || !lastName) return res.json(fail('请填写名和姓'))
  const user = await updateUser(req.user.id, {
    phone: phoneRaw,
    payerPhone: phoneRaw,
    payerFirstName: firstName,
    payerLastName: lastName,
  })
  res.json(ok(await publicUser(user)))
})

// 可选默认头像列表
app.get('/api/user/avatar-presets', authMiddleware, async (_req, res) => {
  res.json(ok({ presets: listAvatarPresets }))
})

// 更新头像：上传图片(dataUrl) 或选择预设(preset)
app.post('/api/user/avatar', authMiddleware, async (req, res) => {
  try {
    const dataUrl = req.body?.dataUrl
    const preset = req.body?.preset
    let avatar = ''
    if (dataUrl) {
      const saved = await saveAvatarUpload(dataUrl, req.user.id)
      avatar = saved.url
    } else if (preset) {
      avatar = resolveAvatarPreset(preset)
    } else {
      return res.json(fail('请上传图片或选择头像'))
    }
    const user = await updateUser(req.user.id, { avatar })
    res.json(ok(await publicUser(user)))
  } catch (err) {
    res.json(fail(err.message || '头像更新失败'))
  }
})

// 获取支付信息
app.get('/api/payment/info', async (_req, res) => {
  res.set('Cache-Control', 'no-store')
  res.json(ok(await getPaymentInfo()))
})

// 游戏线货币（CNY/HKD/USD）与汇率
app.get('/api/game-lines', async (_req, res) => {
  res.set('Cache-Control', 'no-store')
  const settings = await getGameCurrencySettings()
  res.json(ok(toPublicGameLines(settings)))
})

app.put('/api/user/game-currency', authMiddleware, async (req, res) => {
  const user = await findUser(req.user.id)
  const display = await walletDisplaySnapshot(user)
  res.json(ok({ ...await publicUser(user), ...display }))
})

// 获取提供商列表
app.get('/api/providers/list', async (_req, res) => {
  res.json(ok(await getProviders()))
})

// 获取Banner列表
app.get('/api/banners/list', async (_req, res) => {
  res.json(ok(await getBanners()))
})

// 首页最新大奖玩家
app.get('/api/home/big-wins', async (_req, res) => {
  res.json(ok(await getBigWins()))
})

// 首页滚动公告
app.get('/api/home/announcement', async (req, res) => {
  const locale = String(req.query.locale || 'pt-BR').trim()
  const config = await getHomeAnnouncementConfig()
  res.json(ok(toPublicHomeAnnouncement(config, locale)))
})

// 获取媒体代理
app.get('/api/media/proxy', async (req, res) => {
  const url = String(req.query.url || '').trim()
  if (!url) return res.status(400).json(fail('缺少 url'))
  try {
    const { buffer, contentType } = await fetchProxiedImage(url)
    res.setHeader('Content-Type', contentType)
    res.setHeader('Cache-Control', 'public, max-age=86400, stale-while-revalidate=604800')
    res.send(buffer)
  } catch (err) {
    res.status(502).json(fail(err.message || '图片代理失败'))
  }
})

// 获取语言配置
app.get('/api/locales/config', async (_req, res) => {
  res.set('Cache-Control', 'no-store')
  res.json(ok(toPublicLocaleConfig(await getLocaleConfig())))
})

// 获取支持配置
app.get('/api/support/config', async (_req, res) => {
  res.json(ok(toPublicSupportConfig(await getSupportConfig())))
})

// 在线客服（用户端，需登录）
app.get('/api/support/chat/session', authMiddleware, async (req, res) => {
  try {
    const cfg = toPublicSupportConfig(await getSupportConfig())
    if (!cfg.onlineChatEnabled) return res.json(fail('在线客服未开启'))
    const session = await getUserOpenSession(req.user.id)
    res.json(ok({ session }))
  } catch (err) {
    res.json(fail(err.message || '获取会话失败'))
  }
})

app.post('/api/support/chat/session', authMiddleware, async (req, res) => {
  try {
    const cfg = toPublicSupportConfig(await getSupportConfig())
    if (!cfg.onlineChatEnabled) return res.json(fail('在线客服未开启'))
    const session = await getOrCreateUserSession(req.user)
    const messages = await getSessionMessages(session.id, { afterId: 0, limit: 200 })
    res.json(ok({ session, messages }))
  } catch (err) {
    res.json(fail(err.message || '创建会话失败'))
  }
})

app.get('/api/support/chat/session/:id/messages', authMiddleware, async (req, res) => {
  try {
    const session = await getSessionById(req.params.id)
    if (!session || Number(session.userId) !== Number(req.user.id)) {
      return res.json(fail('会话不存在'))
    }
    const messages = await getSessionMessages(session.id, {
      afterId: Number(req.query.afterId) || 0,
      limit: Number(req.query.limit) || 200,
    })
    res.json(ok({ session, messages }))
  } catch (err) {
    res.json(fail(err.message || '获取消息失败'))
  }
})

app.post('/api/support/chat/session/:id/messages', authMiddleware, async (req, res) => {
  try {
    const result = await postUserMessage(req.params.id, req.user, req.body?.content)
    if (!result.ok) return res.json(fail(result.message))
    res.json(ok(result))
  } catch (err) {
    res.json(fail(err.message || '发送失败'))
  }
})

// 站点公开配置（邀请链接域名等，无需登录）
app.get('/api/site/config', (req, res) => {
  res.setHeader('Cache-Control', 'public, max-age=60')
  res.json(ok({ publicSiteUrl: resolvePublicSiteUrl(req, config.publicSiteUrl) }))
})

// 心跳
app.post('/api/presence/ping', optionalAuth, (req, res) => {
  const { clientId, page, path, action } = req.body || {}
  if (!clientId) return res.json(fail('缺少 clientId'))
  const ip = req.headers['x-forwarded-for']?.split(',')[0]?.trim() || req.socket?.remoteAddress || ''
  touchPresence({
    clientId,
    userId: req.user?.id || null,
    username: req.user?.username || '',
    page: page || 'Guest',
    path: path || '/',
    action: action || '浏览',
    ip,
  })
  res.json(ok({ ok: true }))
})

// 离开
app.post('/api/presence/leave', optionalAuth, (req, res) => {
  const { clientId } = req.body || {}
  if (clientId) removePresence(clientId)
  res.json(ok({}))
})

// 获取公告列表
app.get('/api/notices/list', async (_req, res) => {
  res.json(ok(await getNotices()))
})

// 获取游戏分类
app.get('/api/games/categories', async (_req, res) => {
  try {
    res.json(ok(await getGameCategories()))
  } catch (err) {
    console.error('[games/categories]', err.message)
    res.status(500).json(fail(err.message || '获取分类失败'))
  }
})

// 获取游戏列表
app.get('/api/games/list', async (req, res) => {
  try {
    const list = await getGames({
      provider: req.query.provider,
      category: req.query.category,
      q: req.query.q,
    })
    res.setHeader('Cache-Control', 'public, max-age=30, stale-while-revalidate=60')
    res.json(ok(list))
  } catch (err) {
    console.error('[games/list]', err.message)
    res.status(500).json(fail('游戏列表加载失败', 500))
  }
})

// 启动游戏
app.post('/api/games/launch', authMiddleware, async (req, res) => {
  try {
    const { gameId, uniqueId } = req.body || {}
    const game = await getGameById(gameId)
    if (!game) return res.json(fail('游戏不存在'))
    const apiCode = normalizeApiCode(game.apiCode || config.gameApi.defaultApiCode)
    let sessionNotice = ''
    let launchGameBalance = 0

    if (config.gameApi.enabled) {
      const launchIdem = String(uniqueId || `${req.user.id}:ln:${gameId}:${Date.now()}`).slice(0, 58)
      const enterResult = await withUserMoneyLock(req.user.id, async () => {
        const user = await findUser(req.user.id)
        const session = await enterGameSession(user, apiCode, { uniqueId: launchIdem })
        let persistedGame = session.gameBalance ?? user.gameBalance
        // enter 内已 debit-first 时不再二次扣款
        if (!session.localApplied) {
          const nextInPlay = session.gameInPlay ?? session.deposited ?? 0
          const deposited = session.deposited ?? 0
          if (deposited >= 0.01 || Number(nextInPlay) !== Number(user.gameInPlay || 0)) {
            const saved = await applyGameSessionStart(user.id, {
              gameInPlay: nextInPlay,
              deposited,
              refunded: session.refunded ?? 0,
              uniqueId: launchIdem,
            })
            persistedGame = saved.gameBalance
          }
        } else {
          const fresh = await findUser(req.user.id)
          persistedGame = fresh?.gameBalance ?? persistedGame
        }
        return { session, persistedGame, notice: session.notice || '' }
      })

      sessionNotice = enterResult.notice
      launchGameBalance = enterResult.persistedGame || 0
      if (!enterResult.session.ok) return res.json(fail(enterResult.session.error))
      const depositedAmt = Number(enterResult.session.deposited ?? 0)
      if (depositedAmt < 0.01) {
        console.warn('[games/launch] zero upstream deposit', {
          gameId,
          apiCode,
          duplicate: enterResult.session.duplicate,
          gameInPlay: enterResult.session.gameInPlay,
        })
        return res.json(fail('游戏余额未能转入上游，请返回后重新进入游戏'))
      }
    } else {
      const user = await findUser(req.user.id)
      launchGameBalance = user.gameBalance || 0
    }

    const user = await findUser(req.user.id)
    const origin = req.headers.origin || req.headers.referer?.replace(/\/[^/]*$/, '') || ''
    const returnUrl = origin ? `${origin.replace(/\/$/, '')}/` : ''
    const result = (await launchGameUrl(user.username, {
      gameId: game.id,
      provider: game.provider,
      apiCode: game.apiCode,
      gameCode: game.gameCode,
      gameType: game.gameType || '3',
      ip: resolveLaunchIp(req),
      returnUrl,
      currency: await resolveUserGameCurrency(user),
    })) || { error: '游戏接口无响应' }
    if (result.error) {
      console.warn('[games/launch]', gameId, result.error)
      if (config.gameApi.enabled) {
        await withUserMoneyLock(req.user.id, async () => {
          const u = await findUser(req.user.id)
          const rollback = await exitGameSession(u, apiCode)
          if (rollback.sessionSettled || rollback.ok || (rollback.creditAmount ?? 0) >= 0.01 || rollback.persistGameBalance) {
            await settleGameExit(req.user.id, {
              gameInPlay: rollback.sessionSettled ? 0 : (rollback.gameInPlay ?? 0),
              recovered: rollback.creditAmount ?? rollback.recovered ?? 0,
              pnl: rollback.pnl || 0,
              sessionBaseline: rollback.sessionBaseline || u.gameInPlay || 0,
              uniqueId: `${req.user.id}:rb:${Date.now()}`.slice(0, 58),
            })
          }
          if (rollback.needsWithdrawRetry || (rollback.needsRetry && !rollback.sessionSettled)) {
            scheduleUpstreamRecovery(req.user.id, apiCode)
          }
        })
      }
      return res.json(fail(result.error))
    }
    let gameUrl = result.url
    if (!gameUrl && !config.gameApi.enabled) {
      gameUrl = `https://demo.pgsoft.com/${gameId}?lang=pt&token=${req.token.slice(0, 8)}`
    }
    if (!gameUrl) return res.json(fail('游戏启动失败，请确认已转入游戏余额'))
    if (config.gameApi.enabled) {
      await markUserUpstreamReady(user.id)
    }
    const freshUser = await findUser(req.user.id)
    res.json(ok({
      gameId,
      gameUrl,
      name: game.name,
      provider: game.provider || '',
      balance: freshUser?.balance ?? user.balance ?? 0,
      gameBalance: launchGameBalance || freshUser?.gameBalance || user.gameBalance || 0,
      apiCode,
      notice: sessionNotice,
    }))
  } catch (err) {
    console.error('[games/launch]', err)
    res.json(fail('游戏启动异常，请稍后重试'))
  }
})

// 退出游戏：回收该接口全部上游余额；失败也不挡离开，后台重试
app.post('/api/games/exit', authMiddleware, async (req, res) => {
  try {
    const { gameId, apiCode: bodyCode, quick, uniqueId } = req.body || {}
    let apiCode = normalizeApiCode(bodyCode || config.gameApi.defaultApiCode)
    if (gameId) {
      const game = await getGameById(gameId)
      if (game?.apiCode) apiCode = normalizeApiCode(game.apiCode)
    }

    if (!config.gameApi.enabled) {
      const user = await findUser(req.user.id)
      return res.json(ok({ balance: user.balance, gameBalance: user.gameBalance || 0, recovered: 0, pnl: 0 }))
    }

    const idem = String(uniqueId || `${req.user.id}:ex:${apiCode}:${Date.now()}`).slice(0, 58)

    const { session, settled } = await withUserMoneyLock(req.user.id, async () => {
      const user = await findUser(req.user.id)
      const sessionResult = await exitGameSession(user, apiCode, { quick: quick === true })

      if (sessionResult.needsWithdrawRetry || (sessionResult.needsRetry && !sessionResult.sessionSettled)) {
        scheduleUpstreamRecovery(req.user.id, apiCode)
        scheduleUpstreamRecovery(req.user.id, '*')
      } else {
        clearUpstreamRecovery(req.user.id)
      }

      let settledResult
      if (sessionResult.sessionSettled || sessionResult.ok) {
        settledResult = await settleGameExit(req.user.id, {
          gameInPlay: sessionResult.sessionSettled ? 0 : (sessionResult.gameInPlay ?? user.gameInPlay ?? 0),
          recovered: sessionResult.creditAmount ?? sessionResult.recovered ?? 0,
          pnl: sessionResult.pnl || 0,
          sessionBaseline: sessionResult.sessionBaseline ?? user.gameInPlay ?? 0,
          uniqueId: idem,
          gameName: gameId ? String(gameId) : apiCode,
        })
      } else {
        settledResult = {
          balance: user.balance,
          gameBalance: user.gameBalance,
          pnl: 0,
          recovered: 0,
          sessionBaseline: user.gameInPlay || 0,
          gameInPlay: user.gameInPlay || 0,
        }
      }

      return { session: sessionResult, settled: settledResult }
    })

    let notice = session.notice || (session.needsWithdrawRetry ? '上游提回进行中' : '')
    if (session.sessionSettled && (session.sessionBaseline || 0) >= 0.01) {
      const pnl = settled.pnl ?? session.pnl ?? 0
      const pnlText = await formatLedgerAmount(pnl)
      const gbText = await formatLedgerAmount(settled.gameBalance)
      notice = `本局结算 ${pnl >= 0 ? '+' : ''}${pnlText.text}，游戏钱包 ${gbText.text}`
      if (session.needsWithdrawRetry) {
        notice += '；上游提回进行中'
      }
    }

    res.json(ok({
      balance: settled.balance,
      gameBalance: settled.gameBalance,
      recovered: session.recovered || 0,
      pnl: settled.pnl ?? session.pnl ?? 0,
      sessionBaseline: settled.sessionBaseline ?? session.sessionBaseline ?? 0,
      upstreamRemaining: session.upstreamRemaining ?? 0,
      pendingRecovery: Boolean(session.needsWithdrawRetry || (session.needsRetry && !session.sessionSettled)),
      notice,
    }))
  } catch (err) {
    console.error('[games/exit]', err)
    try {
      scheduleUpstreamRecovery(req.user.id, '*')
    } catch { /* ignore */ }
    res.json(fail(err?.message || '退出游戏异常'))
  }
})

// 获取钱包余额
app.get('/api/wallet/balance', authMiddleware, async (req, res) => {
  let user = await findUser(req.user.id)
  let notice = ''
  let localGameBalance = user.gameBalance || 0
  let inPlayBalance = 0
  if (config.gameApi.enabled && req.query.sync !== '0') {
    const recoverStale = req.query.recoverPg === '1'
    const synced = await reconcileGameWallet(user, normalizeApiCode(config.gameApi.defaultApiCode), { recoverStale })
    notice = synced.notice || ''
    localGameBalance = synced.localGameBalance ?? synced.gameBalance ?? localGameBalance
    inPlayBalance = synced.inPlayBalance || 0
    const gameInPlay = Number(user.gameInPlay) || 0
    // 对局中勿触发后台回收，避免从上游提走本局 stake
    if (gameInPlay < 0.01 && (inPlayBalance >= 0.01 || recoverStale)) {
      scheduleUpstreamRecovery(req.user.id, '*')
    }
    const patch = { ...(synced.dbPatch || {}), balance: 0 }
    if (synced.gameBalance != null) patch.gameBalance = synced.gameBalance
    const currentGame = Number(user.gameBalance) || 0
    if (patch.gameBalance != null && Number(patch.gameBalance) < currentGame) {
      delete patch.gameBalance
    }
    if (Object.keys(patch).length) await updateUser(user.id, patch)
    user = await findUser(req.user.id)
  }
  const walletBalance = user.gameBalance || 0
  res.json(ok({
    balance: walletBalance,
    gameBalance: walletBalance,
    localGameBalance,
    inPlayBalance,
    giftBalance: user.giftBalance || 0,
    withdrawableBalance: calcWithdrawableBalance(user),
    currency: config.gameApi.currency,
    notice,
    ...(await walletDisplaySnapshot(user)),
  }))
})

// 转账
app.post('/api/wallet/transfer', authMiddleware, async (req, res) => {
  const { direction, amount, uniqueId } = req.body || {}
  const idem = String(uniqueId || `${req.user.id}:${direction}:${Date.now()}`).slice(0, 64)

  try {
    const user = await findUser(req.user.id)
    const gameCurrency = await resolveUserGameCurrency(user)
    if (direction === 'toGame') {
      const result = await transferToGame(req.user.id, amount, idem, { displayCurrency: gameCurrency })
      const display = await walletDisplaySnapshot(await findUser(req.user.id))
      return res.json(ok({
        balance: result.balance,
        gameBalance: result.gameBalance,
        notice: result.notice || '',
        ...display,
      }))
    }
    if (direction === 'toMain') {
      const result = await transferToMain(req.user.id, amount, idem, { displayCurrency: gameCurrency })
      const display = await walletDisplaySnapshot(await findUser(req.user.id))
      return res.json(ok({ balance: result.balance, gameBalance: result.gameBalance, ...display }))
    }
    if (direction === 'recoverAll') {
      if (!config.gameApi.enabled) {
        const synced = await recoverAllLocal(req.user.id, idem)
        return res.json(ok({ balance: synced.balance, gameBalance: synced.gameBalance }))
      }
      const result = await withUserMoneyLock(req.user.id, async () => {
        const user = await findUser(req.user.id)
        let upstreamNotice = ''
        let upstreamOk = true
        const t0 = Date.now()

        if (config.gameApi.enabled) {
          const recovered = await recoverAllProviders(user)
          upstreamOk = recovered.ok
          upstreamNotice = recovered.notice || ''
          if (recovered.totalRecovered >= 0.01) {
            upstreamNotice = upstreamNotice || `已从上游回收 ${recovered.totalRecovered} USDT`
          } else if (recovered.partial) {
            scheduleUpstreamRecovery(req.user.id, '*')
            upstreamNotice = upstreamNotice || '部分余额回收中，请稍后刷新'
          }
          user = await findUser(req.user.id)
        }

        user = await findUser(req.user.id)
        const gb = user.gameBalance || 0
        console.log('[wallet/recoverAll] done', req.user.id, { ms: Date.now() - t0, gameBalance: gb, upstreamOk })
        return ok({
          balance: gb,
          gameBalance: gb,
          notice: upstreamNotice || '余额已同步至游戏钱包',
        })
      })
      return res.json(result)
    }
    return res.json(fail('无效操作'))
  } catch (err) {
    if (err instanceof WalletError) return res.json(fail(err.message))
    console.error('[wallet/transfer]', err)
    return res.json(fail(err?.message || '转账失败'))
  }
})

// 获取充值选项
app.get('/api/wallet/recharge-options', authMiddleware, async (_req, res) => {
  res.json(ok(await getRechargeOptions()))
})

// 创建充值订单
app.post('/api/wallet/deposit', authMiddleware, async (req, res) => {
  const amount = Number(req.body?.amount)
  const gift = Number(req.body?.gift || 0)
  const payMethod = String(req.body?.payMethod || 'usdt').toLowerCase()
  const cnyChannel = String(req.body?.cnyChannel || 'wechat').toLowerCase()
  const methodCode = String(req.body?.methodCode || '').trim()
  const paymentInfo = await getPaymentInfo()
  const depositCfg = paymentInfo.deposit || {}
  const minDeposit = payMethod.startsWith('cny')
    ? (depositCfg.cny?.minDeposit || 50)
    : (depositCfg.usdt?.minDeposit || config.payment.minDepositBrl)

  if (!amount || amount < minDeposit) {
    return res.json(fail(`最低充值 ${minDeposit} USDT`))
  }

  try {
    const site = resolvePublicSiteUrl(req, config.publicSiteUrl)
    const acceptLang = String(req.body?.language || req.headers['accept-language'] || '').toLowerCase()
    const language = acceptLang.includes('zh') ? 'zh-cn' : 'en-US'
    // 创建订单
    const order = await createDepositOrder(req.user.id, amount, gift, {
      payMethod,
      cnyChannel,
      methodCode,
      clientIp: resolveLaunchIp(req),
      notifyUrl: `${site}/api/wallet/deposit/notify/globalpay`,
      language,
    })
    res.json(ok({
      orderId: order.id,
      payAddress: order.payAddress,
      payAmount: order.payAmount,
      payCurrency: order.payCurrency,
      payNetwork: order.payNetwork,
      payMethod: order.payMethod,
      cnyChannel: order.cnyChannel,
      amountBrl: order.amountBrl,
      giftBrl: order.giftBrl,
      brlPerUsdt: config.payment.brlPerUsdt,
      cnyPerUsdt: order.cnyPerUsdt,
      expiresAt: order.expiresAt,
      status: order.status,
      qrImages: order.qrImages,
      paymentUrl: order.paymentUrl,
      manualReview: order.manualReview,
      pixCode: order.payAddress,
    }))
  } catch (e) {
    res.json(fail(e.message || '创建订单失败'))
  }
})

// 商户通道回调
app.post(
  '/api/wallet/deposit/notify/globalpay',
  async (req, res) => {
    try {
      let body = req.body
      if (typeof body === 'string') {
        body = parseGlobalPayNotifyRaw(body, req.headers['content-type'])
      }
      if (!body || typeof body !== 'object' || Array.isArray(body)) body = {}
      console.info('[globalpay-notify] in', summarizeGlobalPayNotify(body))
      const result = await handleGlobalPayNotify(body, { rawBody: req.rawBody || '' })
      if (!result.ok) {
        return res.status(200).type('text/plain').send('fail')
      }
      return res.status(200).type('text/plain').send('success')
    } catch (err) {
      console.error('[globalpay-notify]', err?.message || err)
      try {
        await logGlobalPayCallback({
          source: 'notify',
          ok: false,
          reason: `exception:${err?.message || err}`,
        })
      } catch { /* ignore */ }
      return res.status(200).type('text/plain').send('fail')
    }
  },
)

// 获取充值订单状态
app.get('/api/wallet/deposit/:orderId/status', authMiddleware, async (req, res) => {
  await pollIncomingPayments()
  const order = await getDepositOrder(req.params.orderId, req.user.id)
  if (!order) return res.json(fail('订单不存在'))
  res.json(ok({
    orderId: order.id,
    status: order.status,
    txHash: order.txHash,
    payAddress: order.payAddress,
    payAmount: order.payAmount,
    payCurrency: order.payCurrency,
    payNetwork: order.payNetwork,
    payMethod: order.payMethod,
    cnyChannel: order.cnyChannel,
    amountBrl: order.amountBrl,
    giftBrl: order.giftBrl,
    paymentUrl: order.payNetwork === 'MERCHANT' ? (order.payAddress?.startsWith('http') ? order.payAddress : undefined) : undefined,
  }))
})

// 创建提现订单
app.post('/api/wallet/withdraw', authMiddleware, async (req, res) => {
  const amount = Number(req.body?.amount)
  const usdtAddress = (req.body?.usdtAddress || '').trim()
  const uniqueId = String(req.body?.uniqueId || `withdraw:${req.user.id}:${Date.now()}`).slice(0, 64)

  if (!amount || amount < config.payment.minWithdrawBrl) {
    return res.json(fail(`最低提现 R$ ${config.payment.minWithdrawBrl}`))
  }
  if (!usdtAddress) return res.json(fail('请填写 Web3 收款地址 (USDT TRC20)'))
  if (!isValidTronAddress(usdtAddress)) return res.json(fail('USDT 地址格式无效，请使用 TRC20 地址'))

  const vip = (await getVipLevel(req.user.vipLevel || 0)) || {}
  const stats = await todayWithdrawStats(req.user.id)
  if (stats.count >= (vip.dayWithdrawCount || 3)) return res.json(fail('今日提现次数已达上限'))
  if (stats.total + amount > (vip.dailyWithdrawLimit || 5000)) return res.json(fail('今日提现总额已达上限'))
  if (amount > (vip.singleWithdraw || 500)) return res.json(fail('超过单笔提现限额'))

  const user = await findUser(req.user.id)
  const feeRate = (vip.withdrawFee || 0) / 100
  const fee = Math.round(amount * feeRate * 100) / 100
  const netBrl = Math.round((amount - fee) * 100) / 100

  try {
    const result = await createWithdrawWithDeduct({
      userId: user.id,
      amount,
      fee,
      netBrl,
      usdtAddress,
      uniqueId,
    })
    const order = result.order
    if (!order?.id) {
      return res.json(fail('提现订单创建失败，请重试'))
    }

    if (usdtAddress !== user.usdtAddress) {
      await updateUser(user.id, { usdtAddress, usdtBound: true })
    }

    // 插入交易记录
    await insertTransaction({
      id: Date.now(),
      userId: user.id,
      orderId: order.id,
      type: 'withdraw',
      amount,
      fee,
      netBrl,
      payAmount: order.payAmount,
      payCurrency: order.payCurrency,
      payNetwork: order.payNetwork,
      toAddress: order.toAddress,
      status: 'pending',
      createdAt: new Date().toLocaleString('zh-CN'),
    })

    res.json(ok({
      orderId: order.id,
      status: 'pending',
      amountBrl: amount,
      feeBrl: fee,
      netBrl,
      payAmount: order.payAmount,
      payCurrency: order.payCurrency,
      payNetwork: order.payNetwork,
      toAddress: order.toAddress,
      brlPerUsdt: config.payment.brlPerUsdt,
      balance: result.balance,
      giftBalance: user.giftBalance || 0,
      withdrawableBalance: calcWithdrawableBalance({ ...user, balance: result.balance }),
    }))
  } catch (err) {
    if (err instanceof WalletError) return res.json(fail(err.message))
    console.error('[wallet/withdraw]', err)
    return res.json(fail(err?.message || '提现失败'))
  }
})

// 获取提现订单状态
app.get('/api/wallet/withdraw/:orderId/status', authMiddleware, async (req, res) => {
  const order = await getWithdrawOrder(req.params.orderId, req.user.id)
  if (!order) return res.json(fail('订单不存在'))
  res.json(ok({
    orderId: order.id,
    status: order.status,
    txHash: order.txHash,
    payAmount: order.payAmount,
    payCurrency: order.payCurrency,
    payNetwork: order.payNetwork,
    toAddress: order.toAddress,
    amountBrl: order.amountBrl,
    feeBrl: order.feeBrl,
    netBrl: order.netBrl,
  }))
})

// 绑定USDT地址
app.post('/api/wallet/bind-usdt', authMiddleware, async (req, res) => {
  const usdtAddress = (req.body?.usdtAddress || '').trim()
  if (!usdtAddress) return res.json(fail('请填写 USDT 地址'))
  if (!isValidTronAddress(usdtAddress)) return res.json(fail('USDT 地址格式无效，请使用 TRC20 地址'))
  const user = await updateUser(req.user.id, { usdtAddress, usdtBound: true })
  res.json(ok(await publicUser(user)))
})

// 获取交易历史
app.get('/api/wallet/history', authMiddleware, async (req, res) => {
  res.json(ok(await getTransactions(req.user.id)))
})

// 获取返点历史
app.get('/api/wallet/rebates', authMiddleware, async (req, res) => {
  res.json(ok(await getRebates(req.user.id)))
})

// 获取投注历史
app.get('/api/wallet/bets', authMiddleware, async (req, res) => {
  res.json(ok(await getBets(req.user.id, { from: req.query.from, to: req.query.to })))
})

// 绑定 PIX 信息
app.post('/api/wallet/bind-pix', authMiddleware, async (req, res) => {
  const { payerCPF, payerEmail, payerFirstName, payerLastName, payerPhone, pixKey, pixType } = req.body || {}
  if (!pixKey || !payerCPF) return res.json(fail('请填写完整 PIX 信息'))
  const user = await updateUser(req.user.id, {
    pixBound: true,
    payerCPF,
    payerEmail: payerEmail || '',
    payerFirstName: payerFirstName || '',
    payerLastName: payerLastName || '',
    payerPhone: payerPhone || '',
    pixKey,
    pixType: pixType || 'cpf',
  })
  res.json(ok(await publicUser(user)))
})

// 获取活动列表
app.get('/api/activities/list', optionalAuth, async (req, res) => {
  const locale = String(req.query?.locale || '').trim()
  res.json(ok(await getActivities(locale || undefined)))
})

// 获取活动详情
app.get('/api/activities/:id', optionalAuth, async (req, res) => {
  const item = await getActivityById(req.params.id)
  if (!item) return res.json(fail('活动不存在'))
  res.json(ok(item))
})

// 获取 CMS 内容
app.get('/api/cms/:type', async (req, res) => {
  const item = await getCmsByType(req.params.type)
  if (!item) return res.json(fail('内容不存在'))
  res.json(ok(item))
})

// 获取 VIP 列表
app.get('/api/vip/list', optionalAuth, async (_req, res) => {
  res.json(ok(await getVipLevels()))
})

// 获取 VIP 信息
app.get('/api/vip/info', authMiddleware, async (req, res) => {
  const levels = await getVipLevels()
  const current = levels.find((v) => v.level === (req.user.vipLevel || 0))
  const next = levels.find((v) => v.level === (req.user.vipLevel || 0) + 1)
  res.json(ok({ current, next, user: await publicUser(req.user) }))
})

// 获取推荐链接
app.get('/api/referral/link', authMiddleware, (req, res) => {
  res.json(ok({ link: buildRegisterInviteLink(req, req.user.inviteCode, config.publicSiteUrl) }))
})

// 获取推荐团队
app.get('/api/referral/team', authMiddleware, async (req, res) => {
  res.json(ok(await getReferralTeam(req.user.id)))
})

// 获取合作伙伴配置
app.get('/api/partnership/config', async (_req, res) => {
  res.json(ok(toPublicPartnershipConfig(await getPartnershipSettings())))
})

// 获取促销活动列表
app.get('/api/promotions/list', authMiddleware, async (_req, res) => {
  res.json(ok(await getActivities()))
})

// 确认充值订单
app.post('/api/admin/deposit/confirm', adminMiddleware, async (req, res) => {
  const order = await getDepositOrder(req.body?.orderId)
  if (!order) return res.json(fail('订单不存在'))
  const result = await completeDepositOrder(order, req.body?.txHash || `manual-${Date.now()}`)
  if (!result.ok) return res.json(fail(result.reason || '确认失败'))
  res.json(ok({ user: await publicUser(result.user), credit: result.credit }))
})

// 镜像游戏封面
app.post('/api/admin/games/mirror-images', adminMiddleware, async (req, res) => {
  const force = !!req.body?.force
  const provider = String(req.body?.provider || 'all')
  const limit = Number(req.body?.limit || 0)
  try {
    const stats = await mirrorAllGameImages({ force, provider, limit })
    res.json(ok(stats))
  } catch (err) {
    console.error('[admin/games/mirror-images]', err)
    res.json(fail(err?.message || '封面本地化失败'))
  }
})

// 确认提现订单
app.post('/api/admin/withdraw/:id/approve', adminMiddleware, async (req, res) => {
  const order = await getWithdrawOrder(req.params.id)
  if (order) {
    if (req.body?.reject) {
      await rejectWithdrawOrder(order, req.body?.reason || 'rejected')
      return res.json(ok({ status: 'failed' }))
    }
    const result = await completeWithdrawOrder(order, req.body?.txHash)
    if (!result.ok) return res.json(fail(result.reason || '确认失败'))
    return res.json(ok(result.order))
  }
  const tx = await findTransactionById(req.params.id)
  if (!tx || tx.type !== 'withdraw') return res.json(fail('记录不存在'))
  if (req.body?.reject) {
    if (tx.orderId) {
      const order = await getWithdrawOrder(tx.orderId)
      if (order) {
        await rejectWithdrawOrder(order, req.body?.reason || 'rejected')
        await updateTransactionByOrder(tx.orderId, 'withdraw', { status: 'failed', txHash: req.body?.txHash || '' })
        return res.json(ok({ ...tx, status: 'failed' }))
      }
    }
    await refundWithdraw(tx.userId, tx.amount, tx.orderId || tx.id, `refund:legacy:${tx.id}`)
    if (tx.orderId) {
      await updateTransactionByOrder(tx.orderId, 'withdraw', { status: 'failed', txHash: req.body?.txHash || '' })
    }
    return res.json(ok({ ...tx, status: 'failed' }))
  }
  if (tx.orderId) {
    await updateTransactionByOrder(tx.orderId, 'withdraw', {
      status: req.body?.reject ? 'failed' : 'completed',
      txHash: req.body?.txHash || '',
    })
  }
  res.json(ok({ ...tx, status: req.body?.reject ? 'failed' : 'completed' }))
})

// 健康检查
app.get('/api/health', async (_req, res) => {
  let dbOk = false
  try {
    await pingDb()
    dbOk = true
  } catch {
    dbOk = false
  }
  res.json({
    ok: true,
    service: 'pg-baxi-backend',
    db: dbOk ? 'mysql' : 'error',
    payment: {
      address: config.payment.address,
      network: config.payment.network,
      currency: config.payment.currency,
    },
  })
})

// 挂载前端
mountFrontend(app)

// 错误处理
app.use((err, _req, res, _next) => {
  console.error(err)
  if (err.type === 'entity.too.large') {
    return res.status(413).json(fail('上传图片过大，请压缩后重试（单张最大 5MB）', 413))
  }
  res.status(500).json(fail(err.message || '服务器错误', 500))
})

// 初始化管理员
async function ensureAdminReady() {
  const { queryOne } = await import('./db.mjs')
  const { seedAdminData } = await import('./scripts/init-admin.mjs')
  const { execute } = await import('./db.mjs')
  const row = await queryOne('SELECT COUNT(*) AS c FROM admin_users').catch(() => null)
  if (!row || Number(row.c) === 0) {
    await seedAdminData(execute)
    console.log('[admin] 已写入默认账号 admin/admin123')
  }
}

// 启动服务
async function start() {
  try {
    await pingDb()
    console.log(`MySQL: ${config.mysql.host}:${config.mysql.port}/${config.mysql.database}`)
    await ensureTables()
    await seedIfEmpty()
    await ensureAdminReady()
    await ensureAdminStaffSchema()
    await syncAdminPermissions()
    await ensureDefaultBanners()
    await ensureBannersSchema()
    await ensureLocaleSettings()
    await ensureSupportSettings()
    await ensureSupportChatSchema()
    await ensureHomeAnnouncementSettings()
    await ensureMerchantApiSettings()
    await ensurePaymentSettings()
    await ensureDepositNotifySchema()
    await ensurePartnershipSettings()
    await ensureGameCurrencySettings()
    await ensureUserSchema()
    await ensureWalletSchema()
    await ensurePartnershipSchema()
    await ensureTransferOutboxSchema()
    await ensureGamesSchema()
    await ensureActivitiesSchema()
    await ensurePromoSchema()
    if (config.gameApi.enabled) {
      const { queryOne } = await import('./db.mjs')
      const row = await queryOne(
        "SELECT COUNT(*) AS c FROM games WHERE game_code IS NOT NULL AND game_code != ''",
      ).catch(() => ({ c: 0 }))
      if (Number(row?.c) === 0) {
        console.log('[games] 未检测到已同步游戏，正在从星汇拉取列表…', config.gameApi.syncCodes.join(', '))
        await ensureSyncProviders()
        const n = await syncGamesFromUpstream(config.gameApi.syncCodes)
        console.log(`[games] 已同步 ${n} 款游戏 (${config.gameApi.currency})`)
      } else {
        const migrated = await migrateGamesToSApiCodes()
        if (migrated > 0) console.log(`[games] 已将 ${migrated} 条游戏切换为 S 线路`)
        const { cleanupDuplicateGames } = await import('./services/gameSync.mjs')
        const removed = await cleanupDuplicateGames()
        if (removed > 0) console.log(`[games] 已清理重复游戏 ${removed} 条`)
      }
    }
  } catch (err) {
    console.error('MySQL 连接失败:', err.message)
    console.error('请检查 backend/.env 中的 MYSQL_* 配置，并确认数据库已在宝塔中创建')
    process.exit(1)
  }

  app.listen(PORT, () => {
    startPaymentPoller()
    startUpstreamRecoveryWorker({ findUser, updateUser })
    startGameCurrencyRateWorker()
    startPartnershipSettlementWorker()
    startSupportChatCleanupWorker()
    console.log(`PG Baxi API: http://localhost:${PORT}/api`)
    console.log(`PG Baxi Site: http://localhost:${PORT}/`)
    console.log(`USDT 收款: ${config.payment.address}`)
    if (config.adminKeyIsWeak) {
      console.warn('[security] ADMIN_KEY 仍为默认弱密钥，遗留 x-admin-key 接口已禁用；请在 .env 设置强 ADMIN_KEY')
    }
    console.log('Demo account: demo / 123456')
    console.log('Admin: admin / admin123  |  Agent: agent / agent123')
  })
}

// 启动服务
start()
