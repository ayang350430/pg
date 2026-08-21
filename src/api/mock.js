export const banners = [
  {
    id: 1,
    type: 'jili',
    title: 'JILI',
    subtitle: 'Events Everyday Rewards Everytime',
    image: '',
    titleI18n: { 'pt-BR': 'JILI', 'zh-CN': 'JILI', 'en-US': 'JILI' },
    subtitleI18n: {
      'pt-BR': 'Events Everyday Rewards Everytime',
      'zh-CN': '每日活动 随时领奖',
      'en-US': 'Events Everyday Rewards Everytime',
    },
    imageI18n: { 'pt-BR': '', 'zh-CN': '', 'en-US': '' },
  },
  {
    id: 2,
    type: 'pg',
    title: 'PG SOFT',
    subtitle: 'Premium Slots Experience',
    image: '',
    titleI18n: { 'pt-BR': 'PG SOFT', 'zh-CN': 'PG SOFT', 'en-US': 'PG SOFT' },
    subtitleI18n: {
      'pt-BR': 'Premium Slots Experience',
      'zh-CN': '精品电子 极致体验',
      'en-US': 'Premium Slots Experience',
    },
    imageI18n: { 'pt-BR': '', 'zh-CN': '', 'en-US': '' },
  },
]

export const notices = [
  { id: 1, title: 'Welcome to PG Baxi', content: 'Enjoy premium slots and PIX instant deposits.', createdAt: '2026-06-01' },
  { id: 2, title: 'Maintenance Notice', content: 'System maintenance every Tuesday 03:00-04:00 BRT.', createdAt: '2026-06-15' },
]

export const activities = [
  { id: 1, title: 'Invite Friends Rewards', stub: 'Invite Friends Rewards', image: '', content: '<p>Invite friends and recharge R$15+ to earn R$10 bonus.</p>' },
  { id: 2, title: 'First Deposit Bonus', stub: 'Up to 120% on first deposit', image: '', content: '<p>Get up to 120% bonus on your first deposit.</p>' },
]

export const cmsContents = [
  { type: 1, title: 'Telegram', content: '<p>Join Telegram: @pgbaxi_support</p>' },
  { type: 2, title: 'First Deposit +20%', content: '<p>First deposit bonus up to 20%.</p>' },
  { type: 3, title: 'Recharge Cashback +10%', content: '<p>10% cashback on recharges above R$100.</p>' },
  { type: 4, title: 'Invite Program', content: '<p>Earn R$10 per valid referral.</p>' },
  { type: 5, title: 'About Us', content: '<p>PG Baxi — premium Brazilian gaming platform.</p>' },
  { type: 6, title: 'Partner Program', content: '<p>Become a partner, earn 35%-70% tiered commission.</p>' },
]

export const vipLevels = [
  { level: 0, name: 'Bronze', upgradeBonus: 0, singleWithdraw: 500, dayWithdraw: 2000, totalRecharge: 0, totalBet: 0 },
  { level: 1, name: 'Silver', upgradeBonus: 50, singleWithdraw: 1000, dayWithdraw: 5000, totalRecharge: 500, totalBet: 2000 },
  { level: 2, name: 'Gold', upgradeBonus: 200, singleWithdraw: 3000, dayWithdraw: 15000, totalRecharge: 2000, totalBet: 10000 },
  { level: 3, name: 'Platinum', upgradeBonus: 500, singleWithdraw: 10000, dayWithdraw: 50000, totalRecharge: 10000, totalBet: 50000 },
]

export const rechargeOptions = [
  { id: 1, money: 30, gift: 6 },
  { id: 2, money: 50, gift: 10 },
  { id: 3, money: 100, gift: 25 },
  { id: 4, money: 200, gift: 60 },
  { id: 5, money: 500, gift: 175 },
  { id: 6, money: 1000, gift: 400 },
]

export const games = [
  { id: 'fortune-tiger', name: 'Fortune Tiger', category: 'popular', provider: 'pg', color: '#e8a317', hot: true, image: 'https://aybk.cn/uploads/20240111/6e19464f046b49b31524bb89078fad0e.webp' },
  { id: 'fortune-ox', name: 'Fortune Ox', category: 'popular', provider: 'pg', color: '#c0392b', hot: true, image: 'https://aybk.cn/uploads/20240111/e076276c5a70d8c7113c986cdc63a005.webp' },
  { id: 'fortune-rabbit', name: 'Fortune Rabbit', category: 'popular', provider: 'pg', color: '#9b59b6', hot: true, image: 'https://aybk.cn/uploads/20240111/d199ae30b5cbfb28c5760a94700d05e3.webp' },
  { id: 'fortune-mouse', name: 'Fortune Mouse', category: 'slots', provider: 'pg', color: '#3498db', image: 'https://aybk.cn/uploads/20240111/86f5216cf29912d184ff17f272a3e6a0.webp' },
  { id: 'fortune-dragon', name: 'Fortune Dragon', category: 'popular', provider: 'pg', color: '#e74c3c', hot: true, image: 'https://cdn.bbrjogo.com/new-pg/B1C2AAF70813648C6A22001C7FD7318E.png' },
  { id: 'mahjong-ways', name: 'Mahjong Ways', category: 'slots', provider: 'pg', color: '#27ae60', image: 'https://aybk.cn/uploads/20240111/dac28515f723cbe2e191e1348b3211eb.webp' },
  { id: 'mahjong-ways2', name: 'Mahjong Ways 2', category: 'slots', provider: 'pg', color: '#16a085', image: 'https://aybk.cn/uploads/20240111/f44c1e3c5f60f9152c9ae4f424da2814.webp' },
  { id: 'wild-bounty', name: 'Wild Bounty', category: 'slots', provider: 'pg', color: '#8e44ad', image: 'https://aybk.cn/uploads/20240111/92157ad5160787fb1125b02692342a64.webp' },
  { id: 'candy-bonanza', name: 'Candy Bonanza', category: 'slots', provider: 'pg', color: '#e91e63', image: 'https://aybk.cn/uploads/20240111/ff8560928c9dbb10b140a6f2584cdd15.webp' },
  { id: 'lucky-neko', name: 'Lucky Neko', category: 'popular', provider: 'pg', color: '#ff5722', image: 'https://aybk.cn/uploads/20240111/af91e5052e702d3269cad66ad9d25838.webp' },
  { id: 'golden-empire', name: 'Golden Empire', category: 'live', provider: 'jili', color: '#f39c12', hot: true, image: 'https://cdn.api-bet.com/game/image/square/jili/en/goldenempire.webp' },
  { id: 'super-ace', name: 'Super Ace', category: 'live', provider: 'jili', color: '#e74c3c', hot: true, image: 'https://cdn.api-bet.com/game/image/square/jili/en/superace.webp' },
]

function buildMockBigWins() {
  const pool = games.filter((g) => g.image)
  const poolChars = 'abcdefghijklmnopqrstuvwxyz0123456789'
  return Array.from({ length: 16 }, (_, i) => {
    const game = pool[i % pool.length]
    const seed = i * 131 + game.id.length * 7
    return {
      id: `bw-${i}-${game.id}`,
      username: `${poolChars[seed % poolChars.length]}****${poolChars[(seed * 17 + 3) % poolChars.length]}`,
      amount: 1200 + (seed % 88000),
      gameId: game.id,
      gameName: game.name,
      gameImage: game.image,
    }
  })
}

export const bigWins = buildMockBigWins()

export const homeAnnouncement = {
  enabled: true,
  link: '/events',
  text: 'Welcome to PG Baxi',
  hotActivity: 'Hot Events',
  textI18n: {
    'zh-CN': '专员: @ttylzs, 七月好运从6C开始! 🍀',
    'en-US': 'Welcome to PG Baxi',
    'pt-BR': 'Bem-vindo ao PG Baxi',
  },
  hotActivityI18n: {
    'zh-CN': '🔥热门活动',
    'en-US': 'Hot Events',
    'pt-BR': '🔥 Atividades',
  },
}

export const mockUser = {
  id: '19XK42',
  uid: '19XK42',
  numericId: 1,
  username: 'demo',
  phone: '+55 11 99999-0000',
  vipLevel: 1,
  vipName: 'Silver',
  memberSince: '2026-01-15',
  balance: 1288.5,
  gameBalance: 500,
  totalRecharge: 800,
  totalBet: 3500,
  rechargeProgress: 40,
  betProgress: 35,
  inviteCode: 'DEMO001',
  avatar: '',
  pixBound: true,
  payerCPF: '12345678901',
  payerEmail: 'demo@pgbaxi.com',
  payerFirstName: 'Demo',
  payerLastName: 'User',
  payerPhone: '+5511999990000',
  pixKey: '12345678901',
  pixType: 'cpf',
}

export const mockTransactions = [
  { id: 1, type: 'deposit', amount: 100, status: 'completed', createdAt: '2026-06-28 14:30' },
  { id: 2, type: 'withdraw', amount: 50, status: 'completed', createdAt: '2026-06-27 10:15' },
  { id: 3, type: 'deposit', amount: 200, status: 'pending', createdAt: '2026-06-29 09:00' },
]

export const mockRebates = [
  { id: 1, money: 12.5, memo: 'Daily rebate 5%', createdAt: '2026-06-28 08:00' },
  { id: 2, money: 8.0, memo: 'Weekly cashback', createdAt: '2026-06-21 08:00' },
]

export const mockBets = [
  { id: 1, gameName: 'Fortune Tiger', betAmount: 10, netAmount: 25, createdAt: '2026-06-28 15:30' },
  { id: 2, gameName: 'Mahjong Ways', betAmount: 20, netAmount: -15, createdAt: '2026-06-28 14:10' },
]

export const mockReferrals = {
  root: { userId: 1, username: 'demo', inviteCode: 'DEMO001', totalRecharge: 500, totalBet: 1200, balance: 100, gameBalance: 5432.44, memberSince: '2026-01-01' },
  earnings: {
    commissionRate: 0,
    commissionRatePct: 0,
    tier1CommissionEst: 0,
    totalCommissionEst: 0,
    rebatesTotal: 0,
    activeMembers: 0,
    netProfit: 0,
    rebates: [],
  },
  summary: { count: 3, totalRecharge: 280, totalBet: 620, totalBalance: 100, commissionEst: 0 },
  tier1: { count: 2, totalRecharge: 230, totalBet: 520, totalBalance: 80, commissionEst: 0, members: [
    { userId: 2, username: 'user_a', phone: '+55 11 90001-0001', tier: 1, totalRecharge: 150, totalBet: 320, balance: 50, commissionEst: 0, createdAt: '2026-06-10' },
    { userId: 3, username: 'user_b', phone: '+55 11 90002-0002', tier: 1, totalRecharge: 80, totalBet: 200, balance: 30, commissionEst: 0, createdAt: '2026-06-12' },
  ]},
  tier2: { count: 1, totalRecharge: 50, totalBet: 100, totalBalance: 20, commissionEst: 0, members: [
    { userId: 4, username: 'user_c', phone: '+55 11 90003-0003', tier: 2, totalRecharge: 50, totalBet: 100, balance: 20, createdAt: '2026-06-15' },
  ]},
  tier3: { count: 0, totalRecharge: 0, totalBet: 0, totalBalance: 0, commissionEst: 0, members: [] },
  partnershipConfig: null,
}

const delay = (ms = 300) => new Promise((r) => setTimeout(r, ms))

export async function mockRequest(method, url, data) {
  await delay()

  if (url === '/auth/login' && method === 'POST') {
    if (data.username === 'demo' && data.password === '123456') {
      return { ok: true, token: 'mock-token-demo', user: mockUser }
    }
    return { ok: false, message: 'Usuário ou senha incorretos' }
  }

  if (url === '/auth/register' && method === 'POST') {
    return { ok: true, token: 'mock-token-new', user: { ...mockUser, username: data.username, id: Date.now(), inviteCode: 'NEW001' } }
  }

  if (url === '/user/profile') return { ok: true, data: mockUser }

  if (url === '/user/avatar-presets') {
    return {
      ok: true,
      data: {
        presets: [
          '/static/avatars/p1.webp',
          '/static/avatars/p2.webp',
          '/static/avatars/p3.webp',
          '/static/avatars/p4.webp',
          '/static/avatars/p5.webp',
          '/static/avatars/p6.webp',
          '/static/avatars/p7.webp',
          '/static/avatars/p8.webp',
        ],
      },
    }
  }

  if (url === '/user/avatar' && method === 'POST') {
    if (data?.preset) mockUser.avatar = data.preset
    else if (data?.dataUrl) mockUser.avatar = data.dataUrl
    else return { ok: false, message: '请上传图片或选择头像' }
    return { ok: true, data: mockUser }
  }

  if (url === '/user/contact' && method === 'POST') {
    Object.assign(mockUser, {
      phone: data.phone || mockUser.phone,
      payerPhone: data.phone || mockUser.payerPhone,
      payerFirstName: data.firstName || mockUser.payerFirstName,
      payerLastName: data.lastName || mockUser.payerLastName,
    })
    return { ok: true, data: mockUser }
  }

  if (url === '/providers/list') {
    const { providers } = await import('../data/homeData.js')
    return { ok: true, data: providers }
  }

  if (url === '/health') return { ok: true, data: { service: 'mock' } }

  if (url === '/games/categories') {
    const counts = {}
    for (const g of games) {
      counts[g.category] = (counts[g.category] || 0) + 1
    }
    const hotCount = games.filter((g) => g.hot).length
    const list = Object.entries(counts).map(([id, count]) => ({ id, count }))
    if (hotCount) list.unshift({ id: 'popular', count: hotCount })
    return { ok: true, data: list }
  }

  if (url === '/games/list') {
    let list = [...games]
    if (data?.provider && data.provider !== 'all') list = list.filter((g) => g.provider === data.provider)
    if (data?.category && data.category !== 'all') {
      if (data.category === 'popular') list = list.filter((g) => g.hot)
      else list = list.filter((g) => g.category === data.category)
    }
    if (data?.q) list = list.filter((g) => g.name.includes(data.q))
    return { ok: true, data: list }
  }

  if (url === '/games/launch' && method === 'POST') {
    const dep = Math.floor(mockUser.gameBalance || 0)
    mockUser.gameBalance = 0
    return {
      ok: true,
      data: {
        gameUrl: `https://demo.pgsoft.com/${data.gameId}?lang=pt`,
        gameId: data.gameId,
        apiCode: 'PG',
        gameBalance: mockUser.gameBalance,
        inGameAmount: dep,
      },
    }
  }

  if (url === '/games/exit' && method === 'POST') {
    return { ok: true, data: { balance: mockUser.balance, gameBalance: mockUser.gameBalance, recovered: 0, notice: '' } }
  }

  if (url === '/wallet/balance') {
    return { ok: true, data: { balance: mockUser.balance, gameBalance: mockUser.gameBalance } }
  }

  if (url === '/wallet/transfer' && method === 'POST') {
    const val = Number(data.amount)
    if (data.direction === 'toGame') { mockUser.balance -= val; mockUser.gameBalance += val }
    else if (data.direction === 'toMain') { mockUser.gameBalance -= val; mockUser.balance += val }
    else if (data.direction === 'recoverAll') { mockUser.balance += mockUser.gameBalance; mockUser.gameBalance = 0 }
    return { ok: true, data: { balance: mockUser.balance, gameBalance: mockUser.gameBalance } }
  }

  if (url === '/wallet/recharge-options') return { ok: true, data: rechargeOptions }

  if (url === '/wallet/deposit' && method === 'POST') {
    const usdt = Number(data.amount)
    const gift = Number(data.gift || 0)
    const orderId = Date.now()
    const payAmount = Math.round((usdt + (orderId % 9999) / 100000) * 1000000) / 1000000
    return {
      ok: true,
      data: {
        orderId,
        payAddress: 'TFiaFE4nyuefTDVwzxjUemgtPpgaZqnPHH',
        payAmount,
        payCurrency: 'USDT',
        payNetwork: 'TRC20',
        amountBrl: usdt,
        giftBrl: gift,
        status: 'pending',
        expiresAt: Date.now() + 30 * 60 * 1000,
      },
    }
  }

  if (url.startsWith('/wallet/deposit/') && url.endsWith('/status')) {
    const gift = 0
    mockUser.balance += 100 + gift
    return {
      ok: true,
      data: {
        orderId: Number(url.split('/')[3]),
        status: 'completed',
        payAddress: 'TFiaFE4nyuefTDVwzxjUemgtPpgaZqnPHH',
        payAmount: 18.18,
        amountBrl: 100,
        giftBrl: gift,
      },
    }
  }

  if (url === '/payment/info') {
    return {
      ok: true,
      data: {
        address: 'TFiaFE4nyuefTDVwzxjUemgtPpgaZqnPHH',
        network: 'TRC20',
        currency: 'USDT',
        brlPerUsdt: 5.5,
      },
    }
  }

  if (url === '/wallet/withdraw' && method === 'POST') {
    const usdt = Number(data.amount)
    const fee = Math.round(usdt * 0.02 * 100) / 100
    const netUsdt = usdt - fee
    const orderId = Date.now()
    const payAmount = Math.round((netUsdt + (orderId % 9999) / 100000) * 1000000) / 1000000
    mockUser.balance -= usdt
    return {
      ok: true,
      data: {
        orderId,
        status: 'pending',
        amountBrl: usdt,
        feeBrl: fee,
        netBrl: netUsdt,
        payAmount,
        payCurrency: 'USDT',
        payNetwork: 'TRC20',
        toAddress: data.usdtAddress || 'TDemoUserUsdtWithdrawAddress123456',
      },
    }
  }

  if (url.startsWith('/wallet/withdraw/') && url.endsWith('/status')) {
    return {
      ok: true,
      data: {
        orderId: Number(url.split('/')[3]),
        status: 'pending',
        payAmount: 18.18,
        toAddress: 'TDemoUserUsdtWithdrawAddress123456',
      },
    }
  }

  if (url === '/wallet/bind-usdt' && method === 'POST') {
    mockUser.usdtAddress = data.usdtAddress
    mockUser.usdtBound = true
    return { ok: true, data: mockUser }
  }

  if (url === '/wallet/history') return { ok: true, data: mockTransactions }
  if (url === '/wallet/rebates') return { ok: true, data: mockRebates }
  if (url === '/wallet/bets') return { ok: true, data: mockBets }

  if (url === '/wallet/bind-pix' && method === 'POST') {
    Object.assign(mockUser, data, { pixBound: true })
    return { ok: true, data: mockUser }
  }

  if (url === '/activities/list') return { ok: true, data: activities }
  if (url.startsWith('/activities/')) {
    const id = url.split('/').pop()
    const item = activities.find((a) => String(a.id) === id)
    return item ? { ok: true, data: item } : { ok: false, message: 'Not found' }
  }

  if (url.startsWith('/cms/')) {
    const type = url.split('/').pop()
    const item = cmsContents.find((c) => String(c.type) === type)
    return item ? { ok: true, data: item } : { ok: false, message: 'Not found' }
  }

  if (url === '/vip/list') return { ok: true, data: vipLevels }
  if (url === '/vip/info') {
    const current = vipLevels.find((v) => v.level === mockUser.vipLevel)
    const next = vipLevels.find((v) => v.level === mockUser.vipLevel + 1)
    return { ok: true, data: { current, next, user: mockUser } }
  }

  if (url === '/referral/link') {
    const { buildRegisterInviteLink } = await import('@/utils/publicSiteUrl')
    return { ok: true, data: { link: buildRegisterInviteLink('DEMO001') } }
  }
  if (url === '/referral/team') {
    const { partnershipCommissionTiers } = await import('@/data/partnershipPlan')
    const min = partnershipCommissionTiers[0]?.rate ?? 35
    const max = partnershipCommissionTiers[partnershipCommissionTiers.length - 1]?.rate ?? 70
    return {
      ok: true,
      data: {
        ...mockReferrals,
        partnershipConfig: {
          tiers: partnershipCommissionTiers,
          activeRechargeMin: 1000,
          activeBetMin: 3000,
          minActiveForPayout: 5,
          commissionRateRange: `${min}%-${max}%`,
        },
      },
    }
  }
  if (url === '/partnership/config') {
    const { partnershipCommissionTiers } = await import('@/data/partnershipPlan')
    const min = partnershipCommissionTiers[0]?.rate ?? 35
    const max = partnershipCommissionTiers[partnershipCommissionTiers.length - 1]?.rate ?? 70
    return {
      ok: true,
      data: {
        tiers: partnershipCommissionTiers,
        activeRechargeMin: 1000,
        activeBetMin: 3000,
        minActiveForPayout: 5,
        commissionRateRange: `${min}%-${max}%`,
      },
    }
  }
  if (url === '/notices/list') return { ok: true, data: notices }
  if (url === '/banners/list') return { ok: true, data: banners }
  if (url === '/home/big-wins') return { ok: true, data: bigWins }
  if (url.startsWith('/home/announcement')) {
    const locale = data?.locale || 'pt-BR'
    const text = homeAnnouncement.textI18n[locale] || homeAnnouncement.text
    const hotActivity = homeAnnouncement.hotActivityI18n[locale] || homeAnnouncement.hotActivity
    return {
      ok: true,
      data: {
        enabled: homeAnnouncement.enabled,
        text,
        hotActivity,
        link: homeAnnouncement.link,
        textI18n: homeAnnouncement.textI18n,
        hotActivityI18n: homeAnnouncement.hotActivityI18n,
      },
    }
  }

  if (url === '/support/config') {
    try {
      const saved = localStorage.getItem('pg_support_mock')
      if (saved) return { ok: true, data: JSON.parse(saved) }
    } catch { /* ignore */ }
    return { ok: true, data: { enabled: false, telegram: '', telegramUrl: '' } }
  }

  return { ok: false, message: 'Not found' }
}
