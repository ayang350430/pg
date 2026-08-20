/** 前台用户在线状态（内存，重启后清空） */
const ONLINE_TTL_MS = 90_000

/** @type {Map<string, object>} */
const byClient = new Map()

// 页面标签
export const PAGE_LABELS = {
  Home: '首页浏览',
  Invite: '邀请好友',
  Events: '活动中心',
  EventDetail: '活动详情',
  Vip: 'VIP 会员',
  Profile: '个人中心',
  Account: '充值/提现',
  PlayRecord: '游戏记录',
  Rebate: '返水记录',
  Bind: '绑定地址',
  Settings: '设置',
  Notices: '公告',
  Cms: '内容页',
  GamePlay: '游戏中',
  Frame: '内嵌页',
  Login: '登录页',
  Register: '注册页',
  Guest: '访客浏览',
}

// 当前时间
function now() {
  return Date.now()
}

// 是否新鲜
function isFresh(entry) {
  return entry && now() - entry.lastSeen <= ONLINE_TTL_MS
}

// 清除过期条目
function pruneStale() {
  const t = now()
  for (const [key, entry] of byClient.entries()) {
    if (t - entry.lastSeen > ONLINE_TTL_MS * 2) byClient.delete(key)
  }
}

// 更新用户在线状态
export function touchPresence(payload) {
  const {
    clientId,
    userId = null,
    username = '',
    page = 'Guest',
    path = '/',
    action = '浏览',
    ip = '',
  } = payload

  if (!clientId) return null

  const pageLabel = PAGE_LABELS[page] || page || '浏览中'
  const entry = {
    clientId,
    userId: userId ? Number(userId) : null,
    username: username || (userId ? `用户#${userId}` : '访客'),
    page,
    pageLabel,
    path,
    action,
    ip,
    lastSeen: now(),
    online: true,
  }
  byClient.set(clientId, entry)
  return entry
}

// 删除用户在线状态
export function removePresence(clientId) {
  if (clientId) byClient.delete(clientId)
}

// 获取用户在线状态
export function getPresenceForUser(userId) {
  pruneStale()
  let best = null
  for (const entry of byClient.values()) {
    if (entry.userId === Number(userId) && isFresh(entry)) {
      if (!best || entry.lastSeen > best.lastSeen) best = entry
    }
  }
  return best
}

// 列出活跃会话
export function listActiveSessions() {
  pruneStale()
  return [...byClient.values()].filter(isFresh)
}

// 获取在线状态统计
export function getPresenceStats() {
  const sessions = listActiveSessions()
  const userIds = new Set(sessions.filter((s) => s.userId).map((s) => s.userId))
  return {
    onlineSessions: sessions.length,
    onlineUsers: userIds.size,
    guests: sessions.filter((s) => !s.userId).length,
  }
}

// 合并用户在线状态
export function mergeUserPresence(userRow, vipName = '') {
  const presence = getPresenceForUser(userRow.id)
  const online = !!presence
  return {
    id: Number(userRow.id),
    username: userRow.username,
    phone: userRow.phone || '',
    vipLevel: userRow.vip_level || 0,
    vipName,
    balance: Number(userRow.balance) || 0,
    gameBalance: Number(userRow.game_balance) || 0,
    giftBalance: Number(userRow.gift_balance) || 0,
    gameInPlay: Number(userRow.game_in_play) || 0,
    totalRecharge: Number(userRow.total_recharge) || 0,
    memberSince: userRow.member_since ? String(userRow.member_since).slice(0, 10) : '',
    online,
    page: presence?.page || '',
    pageLabel: presence?.pageLabel || '—',
    path: presence?.path || '',
    action: presence?.action || (online ? '活跃' : '—'),
    lastSeen: presence?.lastSeen || null,
    ip: presence?.ip || '',
  }
}
