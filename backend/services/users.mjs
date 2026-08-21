import { query, queryOne, execute } from '../db.mjs'
import { getVipLevel } from './vip.mjs'
import { normalizeGameCurrency } from './gameCurrencySettings.mjs'
import crypto from 'node:crypto'

function normalizeGameCurrencyField(code) {
  return normalizeGameCurrency(code || 'USD')
}

/** 用户对外编号：6 位，格式 数字数字字母字母数字数字（中间必有字母） */
const UID_DIGITS = '23456789'
const UID_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'

function pick(chars) {
  return chars[crypto.randomInt(0, chars.length)]
}

export function generateUidCode() {
  return `${pick(UID_DIGITS)}${pick(UID_DIGITS)}${pick(UID_LETTERS)}${pick(UID_LETTERS)}${pick(UID_DIGITS)}${pick(UID_DIGITS)}`
}

export async function allocUniqueUid() {
  for (let i = 0; i < 40; i += 1) {
    const uid = generateUidCode()
    const hit = await queryOne('SELECT id FROM users WHERE uid = ? LIMIT 1', [uid])
    if (!hit) return uid
  }
  throw new Error('无法生成唯一用户编号')
}

// 将数据库行转换为用户对象
function rowToUser(row) {
  if (!row) return null
  let claimed = row.upgrade_bonus_claimed
  if (typeof claimed === 'string') {
    try { claimed = JSON.parse(claimed) } catch { claimed = [] }
  }
  return {
    id: Number(row.id),
    uid: String(row.uid || '').trim(),
    username: row.username,
    passwordHash: row.password_hash,
    phone: row.phone || '',
    vipLevel: row.vip_level || 0,
    memberSince: row.member_since ? String(row.member_since).slice(0, 10) : '',
    balance: Number(row.balance) || 0,
    gameBalance: Number(row.game_balance) || 0,
    giftBalance: Number(row.gift_balance) || 0,
    gameInPlay: Number(row.game_in_play) || 0,
    totalRecharge: Number(row.total_recharge) || 0,
    totalBet: Number(row.total_bet) || 0,
    inviteCode: row.invite_code || '',
    referrerId: row.referrer_id ? Number(row.referrer_id) : null,
    pixBound: !!row.pix_bound,
    payerCPF: row.payer_cpf || '',
    payerEmail: row.payer_email || '',
    payerFirstName: row.payer_first_name || '',
    payerLastName: row.payer_last_name || '',
    payerPhone: row.payer_phone || '',
    pixKey: row.pix_key || '',
    pixType: row.pix_type || 'cpf',
    usdtAddress: row.usdt_address || '',
    usdtBound: !!row.usdt_bound,
    gameCurrency: normalizeGameCurrencyField(row.game_currency),
    upgradeBonusClaimed: claimed || [],
    avatar: row.avatar || '',
    enabled: row.enabled === undefined || row.enabled === null ? true : !!row.enabled,
    upstreamReady: row.upstream_ready === 1 || row.upstream_ready === true,
  }
}

// 字段映射
const PATCH_MAP = {
  passwordHash: 'password_hash',
  vipLevel: 'vip_level',
  memberSince: 'member_since',
  gameBalance: 'game_balance',
  giftBalance: 'gift_balance',
  gameInPlay: 'game_in_play',
  totalRecharge: 'total_recharge',
  totalBet: 'total_bet',
  inviteCode: 'invite_code',
  referrerId: 'referrer_id',
  pixBound: 'pix_bound',
  payerCPF: 'payer_cpf',
  payerEmail: 'payer_email',
  payerFirstName: 'payer_first_name',
  payerLastName: 'payer_last_name',
  payerPhone: 'payer_phone',
  pixKey: 'pix_key',
  pixType: 'pix_type',
  usdtAddress: 'usdt_address',
  usdtBound: 'usdt_bound',
  upgradeBonusClaimed: 'upgrade_bonus_claimed',
  enabled: 'enabled',
  upstreamReady: 'upstream_ready',
  avatar: 'avatar',
  uid: 'uid',
  gameCurrency: 'game_currency',
  phone: 'phone',
}

// 查找用户
export async function findUser(userId) {
  const row = await queryOne('SELECT * FROM users WHERE id = ?', [userId])
  return rowToUser(row)
}

// 查找用户 by 用户名
export async function findUserByUsername(username) {
  const row = await queryOne('SELECT * FROM users WHERE username = ?', [username])
  return rowToUser(row)
}

// 查找用户 by 邀请码
export async function findUserByInviteCode(code) {
  const row = await queryOne('SELECT * FROM users WHERE invite_code = ?', [code])
  return rowToUser(row)
}

export async function findUserByUid(uid) {
  const code = String(uid || '').trim().toUpperCase()
  if (!code) return null
  const row = await queryOne('SELECT * FROM users WHERE uid = ?', [code])
  return rowToUser(row)
}

// 创建用户
export async function createUser(data) {
  const uid = data.uid || await allocUniqueUid()
  const phone = String(data.phone || '').trim()
  const payerPhone = String(data.payerPhone || phone).trim()
  const payerFirstName = String(data.payerFirstName || '').trim()
  const payerLastName = String(data.payerLastName || '').trim()
  const vipLevel = data.vipLevel || 0
  const memberSince = data.memberSince || null
  const balance = data.balance || 0
  const gameBalance = data.gameBalance || 0
  const totalRecharge = data.totalRecharge || 0
  const totalBet = data.totalBet || 0
  const upgradeBonusClaimed = data.upgradeBonusClaimed || []
  await execute(
    `INSERT INTO users (
      id, uid, username, password_hash, phone, vip_level, member_since,
      balance, game_balance, total_recharge, total_bet, invite_code,
      pix_bound, upgrade_bonus_claimed,
      payer_phone, payer_first_name, payer_last_name
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      data.id,
      uid,
      data.username,
      data.passwordHash,
      phone,
      vipLevel,
      memberSince,
      balance,
      gameBalance,
      totalRecharge,
      totalBet,
      data.inviteCode,
      data.pixBound ? 1 : 0,
      JSON.stringify(upgradeBonusClaimed),
      payerPhone,
      payerFirstName,
      payerLastName,
    ],
  )
  // 跳过再查库，注册热路径直接返回内存对象
  return {
    id: Number(data.id),
    uid,
    username: data.username,
    passwordHash: data.passwordHash,
    phone,
    vipLevel,
    memberSince: memberSince ? String(memberSince).slice(0, 10) : '',
    balance,
    gameBalance,
    giftBalance: 0,
    gameInPlay: 0,
    totalRecharge,
    totalBet,
    inviteCode: data.inviteCode,
    referrerId: null,
    pixBound: !!data.pixBound,
    payerCPF: '',
    payerEmail: '',
    payerFirstName,
    payerLastName,
    payerPhone,
    pixKey: '',
    pixType: 'cpf',
    usdtAddress: '',
    usdtBound: false,
    gameCurrency: normalizeGameCurrencyField('USD'),
    upgradeBonusClaimed,
    avatar: '',
    enabled: true,
    upstreamReady: false,
  }
}

// 更新用户
export async function updateUser(userId, patch) {
  const fields = []
  const values = []
  for (const [key, val] of Object.entries(patch)) {
    const col = PATCH_MAP[key] || key
    fields.push(`${col} = ?`)
    if (key === 'upgradeBonusClaimed') {
      values.push(JSON.stringify(val))
    } else if (key === 'pixBound' || key === 'usdtBound' || key === 'upstreamReady') {
      values.push(val ? 1 : 0)
    } else if (key === 'enabled') {
      values.push(val ? 1 : 0)
    } else {
      values.push(val)
    }
  }
  if (!fields.length) return findUser(userId)
  values.push(userId)
  await execute(`UPDATE users SET ${fields.join(', ')} WHERE id = ?`, values)
  return findUser(userId)
}

/** 标记用户已在游戏上游开通账号（首次成功启动游戏后） */
export async function markUserUpstreamReady(userId) {
  const user = await findUser(userId)
  if (!user || user.upstreamReady) return user
  return updateUser(userId, { upstreamReady: true })
}

/** 给缺少 uid 的老用户补号 */
export async function backfillMissingUids() {
  const rows = await query("SELECT id FROM users WHERE uid IS NULL OR uid = ''")
  for (const row of rows) {
    const uid = await allocUniqueUid()
    await execute('UPDATE users SET uid = ? WHERE id = ?', [uid, row.id])
  }
  return rows.length
}

// 公开用户信息：对外 id 为 6 位 uid，numericId 保留内部数字主键
export async function publicUser(user) {
  const vip = await getVipLevel(user.vipLevel || 0)
  const nextVip = await getVipLevel((user.vipLevel || 0) + 1)
  const uid = String(user.uid || '').trim()
  const gb = user.gameBalance || 0
  return {
    id: uid || String(user.id),
    uid,
    numericId: user.id,
    username: user.username,
    phone: user.phone,
    vipLevel: user.vipLevel || 0,
    vipName: vip?.name || 'Bronze',
    memberSince: user.memberSince,
    balance: gb,
    gameBalance: gb,
    giftBalance: user.giftBalance || 0,
    withdrawableBalance: Math.max(0, Math.round((gb - (user.giftBalance || 0)) * 100) / 100),
    totalRecharge: user.totalRecharge || 0,
    totalBet: user.totalBet || 0,
    rechargeProgress: nextVip
      ? Math.min(100, Math.round(((user.totalRecharge || 0) / nextVip.totalRecharge) * 100))
      : 100,
    betProgress: nextVip
      ? Math.min(100, Math.round(((user.totalBet || 0) / nextVip.totalBet) * 100))
      : 100,
    inviteCode: user.inviteCode || '',
    avatar: user.avatar || '',
    pixBound: !!user.pixBound,
    payerCPF: user.payerCPF || '',
    payerEmail: user.payerEmail || '',
    payerFirstName: user.payerFirstName || '',
    payerLastName: user.payerLastName || '',
    payerPhone: user.payerPhone || '',
    pixKey: user.pixKey || '',
    pixType: user.pixType || 'cpf',
    usdtAddress: user.usdtAddress || '',
    usdtBound: !!user.usdtBound,
    gameCurrency: normalizeGameCurrencyField(user.gameCurrency),
  }
}
