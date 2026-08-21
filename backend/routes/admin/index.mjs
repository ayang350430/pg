import { Router } from 'express'
import { ADMIN_MODULES } from '../../constants/adminModules.mjs'
import {
  loginAdmin,
  findAdminById,
  getAdminIdByToken,
  revokeAdminToken,
  publicAdmin,
  listStaff,
  createStaff,
  updateStaff,
  updateStaffPermissions,
  deleteStaff,
} from '../../services/admin/auth.mjs'
import * as banners from '../../services/admin/banners.mjs'
import * as promo from '../../services/admin/promo.mjs'
import * as vipAdmin from '../../services/admin/vipAdmin.mjs'
import * as activitiesAdmin from '../../services/admin/activitiesAdmin.mjs'
import * as withdrawAdmin from '../../services/admin/withdrawAdmin.mjs'
import * as depositAdmin from '../../services/admin/depositAdmin.mjs'
import {
  getLocaleConfig,
  saveLocaleConfig,
  toAdminLocaleConfig,
} from '../../services/localeSettings.mjs'
import * as usersAdmin from '../../services/admin/usersAdmin.mjs'
import * as rtpAdmin from '../../services/admin/rtpAdmin.mjs'
import {
  getMerchantApiSettings,
  saveMerchantApiSettings,
  toAdminMerchantApiSettings,
} from '../../services/merchantSettings.mjs'
import { refreshMerchantToken } from '../../services/merchantAuth.mjs'
import {
  getPaymentSettings,
  savePaymentSettings,
  toAdminPaymentSettings,
  ensureMerchantRsaKeys,
  testMerchantRsaSign,
} from '../../services/paymentSettings.mjs'
import {
  getGameCurrencySettings,
  saveGameCurrencySettings,
  normalizeGameCurrencySettings,
  saveDisplayCurrency,
  toAdminDisplayCurrency,
} from '../../services/gameCurrencySettings.mjs'
import { syncGameCurrencyRates } from '../../services/gameCurrencyRateSync.mjs'
import {
  getSupportConfig,
  saveSupportConfig,
  toAdminSupportConfig,
} from '../../services/supportSettings.mjs'
import {
  listAdminSessions,
  getSessionById,
  getSessionMessages,
  postAgentMessage,
  closeSession,
  getSessionSnapshot,
} from '../../services/supportChat.mjs'
import {
  getHomeAnnouncementConfig,
  saveHomeAnnouncementConfig,
  toAdminHomeAnnouncement,
} from '../../services/homeAnnouncement.mjs'
import { ADMIN_MODULE_LIST } from '../../constants/adminModules.mjs'
import { listConsoleLogs, consoleLogMeta, clearConsoleLogs } from '../../services/adminLog.mjs'
import { saveBannerUpload, saveActivityUpload, savePaymentQrUpload } from '../../services/uploads.mjs'
import { getAdminTeam, searchTeamRoots, listAdminTeamDeposits } from '../../services/admin/teamAdmin.mjs'
import { getAdminDashboard } from '../../services/admin/dashboardAdmin.mjs'
import {
  getPartnershipSettings,
  savePartnershipSettings,
  DEFAULT_PARTNERSHIP_SETTINGS,
} from '../../services/partnershipSettings.mjs'
import {
  upsertPartnershipSettlement,
  payPartnershipCommissionWithMessage,
  settleAllPartnerships,
  getPartnershipSettlementRecord,
} from '../../services/partnershipSettlement.mjs'
import { currentYearMonth, previousYearMonth } from '../../services/partnershipStats.mjs'

function ok(data) {
  return { ok: true, data }
}

function fail(message, status = 400) {
  return { ok: false, message, status }
}

async function adminAuth(req, res, next) {
  try {
    const header = req.headers.authorization || ''
    const token = header.replace(/^Bearer\s+/i, '')
    const adminId = await getAdminIdByToken(token)
    if (!adminId) return res.status(401).json(fail('未登录', 401))
    const admin = await findAdminById(adminId)
    if (!admin) return res.status(401).json(fail('账号无效', 401))
    req.admin = admin
    req.adminToken = token
    next()
  } catch (err) {
    next(err)
  }
}

function requireModule(moduleKey) {
  return (req, res, next) => {
    if (!req.admin.modules.includes(moduleKey)) {
      return res.status(403).json(fail('无该模块权限', 403))
    }
    next()
  }
}

const router = Router()

function wrap(fn) {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next)
}

router.post('/auth/login', wrap(async (req, res) => {
  const { username, password } = req.body || {}
  if (!username || !password) return res.json(fail('请填写用户名和密码'))
  const result = await loginAdmin(username, password)
  if (!result) return res.json(fail('用户名或密码错误'))
  res.json({ ok: true, token: result.token, admin: publicAdmin(result.admin) })
}))

router.post('/auth/logout', adminAuth, async (req, res) => {
  await revokeAdminToken(req.adminToken)
  res.json(ok({}))
})

router.get('/auth/me', adminAuth, (req, res) => {
  res.json(ok({ admin: publicAdmin(req.admin), modules: ADMIN_MODULE_LIST.filter((m) => req.admin.modules.includes(m.key)) }))
})

// --- banners ---
const bannersRouter = Router()
bannersRouter.use(adminAuth, requireModule(ADMIN_MODULES.BANNERS))
bannersRouter.post('/upload', wrap(async (req, res) => {
  const result = await saveBannerUpload(req.body?.dataUrl)
  res.json(ok(result))
}))
bannersRouter.get('/home-announcement', async (_req, res) => {
  res.json(ok(toAdminHomeAnnouncement(await getHomeAnnouncementConfig())))
})
bannersRouter.put('/home-announcement', wrap(async (req, res) => {
  const saved = await saveHomeAnnouncementConfig(req.body || {})
  res.json(ok(toAdminHomeAnnouncement(saved)))
}))
bannersRouter.get('/', async (_req, res) => res.json(ok(await banners.listBanners())))
bannersRouter.post('/', async (req, res) => res.json(ok(await banners.createBanner(req.body || {}))))
bannersRouter.put('/:id', async (req, res) => {
  const item = await banners.updateBanner(req.params.id, req.body || {})
  if (!item) return res.json(fail('不存在'))
  res.json(ok(item))
})
bannersRouter.delete('/:id', async (req, res) => {
  await banners.deleteBanner(req.params.id)
  res.json(ok({}))
})
bannersRouter.post('/upload', wrap(async (req, res) => {
  const result = await saveBannerUpload(req.body?.dataUrl)
  res.json(ok(result))
}))
router.use('/banners', bannersRouter)

// --- cashback ---
const cashbackRouter = Router()
cashbackRouter.use(adminAuth, requireModule(ADMIN_MODULES.CASHBACK))
cashbackRouter.get('/', async (_req, res) => {
  const setting = await promo.getPromo('cashback')
  const gifts = await promo.listRechargeGifts()
  res.json(ok({ setting, rechargeGifts: gifts }))
})
cashbackRouter.put('/', async (req, res) => {
  const setting = await promo.upsertPromo('cashback', req.body?.setting || req.body || {})
  res.json(ok({ setting }))
})
cashbackRouter.put('/gifts/:id', wrap(async (req, res) => {
  const { money, gift } = req.body || {}
  const row = await promo.updateRechargeGift(req.params.id, money, gift)
  res.json(ok(row))
}))
cashbackRouter.post('/gifts', wrap(async (req, res) => {
  const row = await promo.createRechargeGift(req.body?.money, req.body?.gift)
  res.json(ok(row))
}))
cashbackRouter.delete('/gifts/:id', wrap(async (req, res) => {
  await promo.deleteRechargeGift(req.params.id)
  res.json(ok({}))
}))
router.use('/cashback', cashbackRouter)

// --- first deposit ---
const firstDepositRouter = Router()
firstDepositRouter.use(adminAuth, requireModule(ADMIN_MODULES.FIRST_DEPOSIT))
firstDepositRouter.get('/', async (_req, res) => res.json(ok(await promo.getPromo('first_deposit'))))
firstDepositRouter.put('/', async (req, res) => res.json(ok(await promo.upsertPromo('first_deposit', req.body || {}))))
router.use('/first-deposit', firstDepositRouter)

// --- vip ---
const vipRouter = Router()
vipRouter.use(adminAuth, requireModule(ADMIN_MODULES.VIP))
vipRouter.get('/', async (_req, res) => res.json(ok(await vipAdmin.listVipLevels())))
vipRouter.post('/', async (req, res) => res.json(ok(await vipAdmin.createVipLevel(req.body || {}))))
vipRouter.put('/:level', async (req, res) => res.json(ok(await vipAdmin.updateVipLevel(req.params.level, req.body || {}))))
vipRouter.delete('/:level', async (req, res) => {
  const result = await vipAdmin.deleteVipLevel(req.params.level)
  if (!result.ok) return res.json(fail('至少保留一个等级'))
  res.json(ok({}))
})
router.use('/vip-levels', vipRouter)

// --- activities ---
const activitiesRouter = Router()
activitiesRouter.use(adminAuth, requireModule(ADMIN_MODULES.ACTIVITIES))
activitiesRouter.post('/upload', wrap(async (req, res) => {
  const result = await saveActivityUpload(req.body?.dataUrl)
  res.json(ok(result))
}))
activitiesRouter.get('/', async (_req, res) => res.json(ok(await activitiesAdmin.listActivities())))
activitiesRouter.post('/', async (req, res) => res.json(ok(await activitiesAdmin.createActivity(req.body || {}))))
activitiesRouter.put('/:id', async (req, res) => res.json(ok(await activitiesAdmin.updateActivity(req.params.id, req.body || {}))))
activitiesRouter.delete('/:id', async (req, res) => {
  await activitiesAdmin.deleteActivity(req.params.id)
  res.json(ok({}))
})
router.use('/activities', activitiesRouter)

// --- deposits ---
const depositsRouter = Router()
depositsRouter.use(adminAuth, requireModule(ADMIN_MODULES.DEPOSITS))
depositsRouter.get('/', wrap(async (req, res) => {
  const { status, userId, username, from, to, page, pageSize, limit, offset } = req.query || {}
  const data = await depositAdmin.listForAdmin({
    status: status || undefined,
    userId: userId || undefined,
    username: username || undefined,
    from: from || undefined,
    to: to || undefined,
    page: page ? Number(page) : undefined,
    pageSize: pageSize ? Number(pageSize) : undefined,
    limit: limit ? Number(limit) : undefined,
    offset: offset ? Number(offset) : undefined,
  })
  res.json(ok(data))
}))
depositsRouter.get('/users/:userId', async (req, res) => {
  const data = await depositAdmin.getUserHistory(req.params.userId)
  if (!data) return res.json(fail('用户不存在'))
  res.json(ok(data))
})
depositsRouter.post('/:id/confirm', async (req, res) => {
  const result = await depositAdmin.confirmDeposit(req.params.id, req.body?.txHash)
  if (!result.ok) return res.json(fail(result.message))
  res.json(ok({ credit: result.credit }))
})
depositsRouter.post('/:id/reject', async (req, res) => {
  const result = await depositAdmin.rejectDeposit(req.params.id, req.body?.reason)
  if (!result.ok) return res.json(fail(result.message))
  res.json(ok({}))
})
router.use('/deposits', depositsRouter)

// --- withdrawals ---
const withdrawalsRouter = Router()
withdrawalsRouter.use(adminAuth, requireModule(ADMIN_MODULES.WITHDRAWALS))
withdrawalsRouter.get('/', wrap(async (req, res) => {
  const { status, userId, username, page, pageSize, limit, offset } = req.query || {}
  const data = await withdrawAdmin.listForAdmin({
    status: status || undefined,
    userId: userId || undefined,
    username: username || undefined,
    page: page ? Number(page) : undefined,
    pageSize: pageSize ? Number(pageSize) : undefined,
    limit: limit ? Number(limit) : undefined,
    offset: offset ? Number(offset) : undefined,
  })
  res.json(ok(data))
}))
withdrawalsRouter.get('/users/:userId', async (req, res) => {
  const data = await withdrawAdmin.getUserHistory(req.params.userId)
  if (!data) return res.json(fail('用户不存在'))
  res.json(ok(data))
})
withdrawalsRouter.post('/:id/approve', async (req, res) => {
  const result = await withdrawAdmin.approveWithdraw(req.params.id, req.body?.txHash)
  if (!result.ok) return res.json(fail(result.message))
  res.json(ok(result.order))
})
withdrawalsRouter.post('/:id/reject', async (req, res) => {
  const result = await withdrawAdmin.rejectWithdraw(req.params.id, req.body?.reason)
  if (!result.ok) return res.json(fail(result.message))
  res.json(ok({}))
})
router.use('/withdrawals', withdrawalsRouter)

// --- locales ---
const localesRouter = Router()
localesRouter.use(adminAuth, requireModule(ADMIN_MODULES.LOCALES))
localesRouter.get('/', async (_req, res) => {
  const config = await getLocaleConfig()
  res.json(ok(toAdminLocaleConfig(config)))
})
localesRouter.put('/', wrap(async (req, res) => {
  const { defaultLocale, enabled } = req.body || {}
  const saved = await saveLocaleConfig({ defaultLocale, enabled })
  res.json(ok(toAdminLocaleConfig(saved)))
}))
router.use('/locales', localesRouter)

// --- users monitor ---
const usersRouter = Router()
usersRouter.use(adminAuth, requireModule(ADMIN_MODULES.USERS))
usersRouter.get('/', wrap(async (req, res) => {
  const onlineOnly = req.query.onlineOnly === '1' || req.query.onlineOnly === 'true'
  const q = req.query.q || ''
  const page = Number(req.query.page) || 1
  const pageSize = Number(req.query.pageSize) || 20
  res.json(ok(await usersAdmin.listUsersMonitor({ onlineOnly, q, page, pageSize })))
}))
usersRouter.post('/:id/ban', wrap(async (req, res) => {
  const banned = req.body?.banned !== false
  const result = await usersAdmin.setUserBanned(req.params.id, banned)
  if (!result.ok) return res.json(fail(result.message))
  res.json(ok(result))
}))
usersRouter.post('/:id/balance', wrap(async (req, res) => {
  const { wallet, amount, memo } = req.body || {}
  const result = await usersAdmin.adjustUserBalance(req.params.id, { wallet, amount, memo })
  if (!result.ok) return res.json(fail(result.message))
  res.json(ok(result))
}))
usersRouter.get('/platform-token', wrap(async (_req, res) => {
  const settings = await getMerchantApiSettings()
  res.json(ok(toAdminMerchantApiSettings(settings)))
}))
usersRouter.post('/platform-token/refresh', wrap(async (_req, res) => {
  const result = await refreshMerchantToken({ force: true })
  if (!result.ok) return res.json(fail(result.message))
  const settings = await getMerchantApiSettings()
  res.json(ok({ ...toAdminMerchantApiSettings(settings), refreshed: true }))
}))
usersRouter.put('/platform-token', wrap(async (req, res) => {
  const saved = await saveMerchantApiSettings(req.body || {})
  res.json(ok(saved))
}))
usersRouter.get('/merchant/list', wrap(async (req, res) => {
  const result = await rtpAdmin.searchMerchantMembers({
    page: req.query.page,
    size: req.query.size,
    username: req.query.username || req.query.q,
  })
  if (!result.ok) return res.json(fail(result.message))
  res.json(ok(result))
}))
usersRouter.post('/rtp/batch', wrap(async (req, res) => {
  const result = rtpAdmin.startBatchSaveUserRtp(req.body || {})
  if (!result.ok) return res.json(fail(result.message))
  res.json(ok(result))
}))
usersRouter.get('/rtp/batch/:jobId', wrap(async (req, res) => {
  const result = rtpAdmin.getBatchRtpJob(req.params.jobId)
  if (!result.ok) return res.json(fail(result.message))
  res.json(ok(result))
}))
usersRouter.get('/:id/merchant-member', wrap(async (req, res) => {
  const result = await rtpAdmin.lookupUserMerchantMember(req.params.id)
  if (!result.ok) return res.json(fail(result.message))
  res.json(ok(result))
}))
usersRouter.get('/:id/rtp', wrap(async (req, res) => {
  const result = await rtpAdmin.getUserRtpPanel(req.params.id, req.query.memberKey)
  if (!result.ok) return res.json(fail(result.message))
  res.json(ok(result))
}))
usersRouter.get('/:id/rtp/:apiCode', wrap(async (req, res) => {
  const result = await rtpAdmin.fetchUserRtp(req.params.id, req.params.apiCode, req.query.memberKey)
  if (!result.ok) return res.json(fail(result.message))
  res.json(ok(result))
}))
usersRouter.patch('/:id/rtp/:apiCode', wrap(async (req, res) => {
  const result = await rtpAdmin.saveUserRtp(req.params.id, req.params.apiCode, req.body?.rtp, req.body?.memberKey)
  if (!result.ok) return res.json(fail(result.message))
  res.json(ok(result))
}))
router.use('/users', usersRouter)

// --- payment deposit settings ---
const paymentRouter = Router()
paymentRouter.use(adminAuth, requireModule(ADMIN_MODULES.USERS))
paymentRouter.get('/', async (_req, res) => {
  res.json(ok(toAdminPaymentSettings(await getPaymentSettings())))
})
paymentRouter.put('/', wrap(async (req, res) => {
  const saved = await savePaymentSettings(req.body || {})
  res.json(ok(toAdminPaymentSettings(saved)))
}))
paymentRouter.post('/upload-qrcode', wrap(async (req, res) => {
  const kind = String(req.body?.kind || 'qr').toLowerCase()
  if (!['wechat', 'alipay'].includes(kind)) return res.json(fail('kind 须为 wechat 或 alipay'))
  const result = await savePaymentQrUpload(req.body?.dataUrl, kind)
  res.json(ok({ ...result, kind }))
}))
paymentRouter.post('/rsa-keys', wrap(async (req, res) => {
  const force = req.body?.force !== false
  const saved = await ensureMerchantRsaKeys({ force })
  res.json(ok({
    rotated: force,
    merchantPublicKey: saved.cny.merchant.merchantPublicKey || '',
    settings: toAdminPaymentSettings(saved),
  }))
}))
paymentRouter.post('/rsa-test', wrap(async (_req, res) => {
  const result = await testMerchantRsaSign()
  res.json(ok(result))
}))
router.use('/payment', paymentRouter)

const gameCurrencyRouter = Router()
gameCurrencyRouter.use(adminAuth, requireModule(ADMIN_MODULES.USERS))
gameCurrencyRouter.get('/', async (_req, res) => {
  res.json(ok(normalizeGameCurrencySettings(await getGameCurrencySettings())))
})
gameCurrencyRouter.put('/', wrap(async (req, res) => {
  const saved = await saveGameCurrencySettings(req.body || {})
  res.json(ok(normalizeGameCurrencySettings(saved)))
}))
gameCurrencyRouter.post('/sync-rates', wrap(async (req, res) => {
  const result = await syncGameCurrencyRates({ force: req.body?.force !== false })
  res.json(ok(result))
}))
router.use('/game-currency', gameCurrencyRouter)

const displayCurrencyRouter = Router()
displayCurrencyRouter.use(adminAuth, requireModule(ADMIN_MODULES.DISPLAY_CURRENCY))
displayCurrencyRouter.get('/', async (_req, res) => {
  res.json(ok(toAdminDisplayCurrency(await getGameCurrencySettings())))
})
displayCurrencyRouter.put('/', wrap(async (req, res) => {
  const raw = String(req.body?.displayCurrency || '').toUpperCase()
  if (raw !== 'USDT' && raw !== 'CNY') {
    return res.json(fail('请选择 USDT 或人民币'))
  }
  const saved = await saveDisplayCurrency(raw)
  res.json(ok(toAdminDisplayCurrency(saved)))
}))
router.use('/display-currency', displayCurrencyRouter)

// --- support ---
const supportRouter = Router()
supportRouter.use(adminAuth, requireModule(ADMIN_MODULES.SUPPORT))
supportRouter.get('/', async (_req, res) => {
  res.json(ok(toAdminSupportConfig(await getSupportConfig())))
})
supportRouter.put('/', wrap(async (req, res) => {
  const { enabled, telegram, onlineChatEnabled } = req.body || {}
  const saved = await saveSupportConfig({ enabled, telegram, onlineChatEnabled })
  res.json(ok(toAdminSupportConfig(saved)))
}))
router.use('/support', supportRouter)

// --- support chat (管理员 + 客服身份) ---
const supportChatRouter = Router()
supportChatRouter.use(adminAuth, requireModule(ADMIN_MODULES.SUPPORT_CHAT))
supportChatRouter.get('/sessions', wrap(async (req, res) => {
  const status = String(req.query.status || 'open')
  const list = await listAdminSessions({
    status,
    limit: Number(req.query.limit) || 50,
    offset: Number(req.query.offset) || 0,
  })
  res.json(ok({ items: list }))
}))
supportChatRouter.get('/sessions/:id', wrap(async (req, res) => {
  const session = await getSessionById(req.params.id)
  if (!session) return res.json(fail('会话不存在'))
  res.json(ok(session))
}))
supportChatRouter.get('/sessions/:id/messages', wrap(async (req, res) => {
  const session = await getSessionById(req.params.id)
  if (!session) return res.json(fail('会话不存在'))
  const messages = await getSessionMessages(req.params.id, {
    afterId: Number(req.query.afterId) || 0,
    limit: Number(req.query.limit) || 200,
  })
  res.json(ok({ session, messages }))
}))
supportChatRouter.post('/sessions/:id/messages', wrap(async (req, res) => {
  const result = await postAgentMessage(req.params.id, req.admin, req.body?.content)
  if (!result.ok) return res.json(fail(result.message))
  res.json(ok(result))
}))
supportChatRouter.post('/sessions/:id/close', wrap(async (req, res) => {
  const result = await closeSession(req.params.id, req.admin)
  if (!result.ok) return res.json(fail(result.message))
  res.json(ok(result))
}))
supportChatRouter.get('/sessions/:id/snapshot', wrap(async (req, res) => {
  const result = await getSessionSnapshot(req.params.id)
  if (!result.ok) return res.json(fail(result.message))
  res.json(ok(result))
}))
router.use('/support-chat', supportChatRouter)

// --- dashboard (数据中心) ---
const dashboardRouter = Router()
dashboardRouter.use(adminAuth, requireModule(ADMIN_MODULES.DASHBOARD))
dashboardRouter.get('/', wrap(async (req, res) => {
  res.json(ok(await getAdminDashboard(req.query || {})))
}))
router.use('/dashboard', dashboardRouter)

// --- team (代理下级) ---
const teamRouter = Router()
teamRouter.use(adminAuth, requireModule(ADMIN_MODULES.TEAM))
teamRouter.get('/', wrap(async (req, res) => {
  const result = await getAdminTeam(req.admin, req.query || {})
  if (!result.ok) return res.json(fail(result.message))
  res.json(ok(result.data))
}))
teamRouter.get('/deposits', wrap(async (req, res) => {
  const result = await listAdminTeamDeposits(req.admin, req.query || {})
  if (!result.ok) return res.json(fail(result.message))
  res.json(ok(result.data))
}))
teamRouter.get('/search', wrap(async (req, res) => {
  if (req.admin.role !== 'admin') return res.status(403).json(fail('仅管理员可搜索', 403))
  res.json(ok(await searchTeamRoots(req.query.q, {
    page: req.query.page,
    pageSize: req.query.pageSize,
  })))
}))
teamRouter.get('/settings', wrap(async (_req, res) => {
  res.json(ok(await getPartnershipSettings()))
}))
teamRouter.put('/settings', wrap(async (req, res) => {
  if (req.admin.role !== 'admin') return res.status(403).json(fail('仅管理员可修改佣金档位', 403))
  try {
    const saved = await savePartnershipSettings(req.body || {})
    res.json(ok(saved))
  } catch (e) {
    res.json(fail(e.message || '保存失败'))
  }
}))
teamRouter.post('/settings/reset', wrap(async (req, res) => {
  if (req.admin.role !== 'admin') return res.status(403).json(fail('仅管理员可重置佣金档位', 403))
  const saved = await savePartnershipSettings(DEFAULT_PARTNERSHIP_SETTINGS)
  res.json(ok(saved))
}))
teamRouter.get('/settlements/preview', wrap(async (req, res) => {
  if (req.admin.role !== 'admin') return res.status(403).json(fail('仅管理员可预览结算', 403))
  const userId = Number(req.query.userId)
  const month = String(req.query.month || previousYearMonth(currentYearMonth()))
  if (!userId) return res.json(fail('请指定代理 userId'))
  const preview = await upsertPartnershipSettlement(userId, month)
  const record = await getPartnershipSettlementRecord(userId, month)
  res.json(ok({ month, preview, record }))
}))
teamRouter.post('/settlements/pay', wrap(async (req, res) => {
  if (req.admin.role !== 'admin') return res.status(403).json(fail('仅管理员可发放佣金', 403))
  const userId = Number(req.body?.userId)
  const month = String(req.body?.month || previousYearMonth(currentYearMonth()))
  if (!userId) return res.json(fail('请指定代理 userId'))
  const result = await payPartnershipCommissionWithMessage(userId, month)
  res.json(ok({ month, userId, ...result }))
}))
teamRouter.post('/settlements/pay-all', wrap(async (req, res) => {
  if (req.admin.role !== 'admin') return res.status(403).json(fail('仅管理员可批量发放', 403))
  const month = String(req.body?.month || previousYearMonth(currentYearMonth()))
  const batch = await settleAllPartnerships(month)
  res.json(ok(batch))
}))
router.use('/team', teamRouter)

// --- permissions (admin only) ---
const permRouter = Router()
permRouter.use(adminAuth, requireModule(ADMIN_MODULES.PERMISSIONS))
permRouter.get('/modules', (_req, res) => res.json(ok(ADMIN_MODULE_LIST)))
permRouter.get('/staff', async (_req, res) => res.json(ok(await listStaff())))
permRouter.post('/staff', async (req, res) => {
  const { username, password, role, permissions, linkedUserId, linkedUserIds } = req.body || {}
  if (!username || !password) return res.json(fail('请填写用户名和密码'))
  try {
    const staff = await createStaff({ username, password, role: role || 'agent', permissions, linkedUserId, linkedUserIds })
    res.json(ok(publicAdmin(staff)))
  } catch (e) {
    res.json(fail(e.code === 'ER_DUP_ENTRY' ? '用户名已存在' : e.message))
  }
})
permRouter.put('/staff/:id/permissions', async (req, res) => {
  const staff = await updateStaffPermissions(Number(req.params.id), req.body?.permissions || [])
  if (!staff) return res.json(fail('用户不存在'))
  res.json(ok(publicAdmin(staff)))
})
permRouter.put('/staff/:id', wrap(async (req, res) => {
  const id = Number(req.params.id)
  const { password, enabled, linkedUserId, linkedUserIds } = req.body || {}
  if (password != null && String(password).length < 6) {
    return res.json(fail('密码至少 6 位'))
  }
  if (enabled === false && Number(req.admin.id) === id) {
    return res.json(fail('不能停用自己的账号'))
  }
  const staff = await updateStaff(id, { password, enabled, linkedUserId, linkedUserIds })
  if (!staff) return res.json(fail('用户不存在或无法修改'))
  res.json(ok(publicAdmin(staff)))
}))
permRouter.delete('/staff/:id', async (req, res) => {
  const result = await deleteStaff(Number(req.params.id))
  if (!result.ok) return res.json(fail('无法删除管理员账号'))
  res.json(ok({}))
})
router.use('/permissions', permRouter)

// --- logs (admin only) ---
const logsRouter = Router()
logsRouter.use(adminAuth, requireModule(ADMIN_MODULES.LOGS))
logsRouter.get('/', wrap(async (req, res) => {
  const items = listConsoleLogs({
    level: req.query?.level,
    q: req.query?.q,
    limit: req.query?.limit,
  })
  res.json(ok({ items, ...consoleLogMeta() }))
}))
logsRouter.post('/clear', wrap(async (_req, res) => {
  clearConsoleLogs()
  res.json(ok({ cleared: true }))
}))
router.use('/logs', logsRouter)

export default router
