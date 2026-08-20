export const providers = [
  { id: 'pg', label: 'PG', color: '#c0392b' },
  { id: 'jdb', label: 'JDB', color: '#3498db' },
  { id: 'jili', label: 'JILI', color: '#f5c518' },
  { id: 'pp', label: 'PP', color: '#e67e22' },
  { id: 'cq9', label: 'CQ9', color: '#9b59b6' },
  { id: 'fc', label: 'FC', color: '#1abc9c' },
  { id: 'lgd', label: 'LGD', color: '#e74c3c' },
  { id: 'booongo', label: 'Booongo', color: '#2ecc71' },
  { id: 'evoplay', label: 'EVOPLAY', color: '#34495e' },
  { id: 'habanero', label: 'Habanero', color: '#d35400' },
]

// 封面图来自 pg.sql 中的远程 CDN（本地 public/images/games/ 无图片文件）
const GAME_IMAGES = {
  'mahjong-ways2': 'https://aybk.cn/uploads/20240111/f44c1e3c5f60f9152c9ae4f424da2814.webp',
  'treasures-aztec': 'https://aybk.cn/uploads/20240111/80cab95d0d952695144b7c4a35acae00.webp',
  'leprechaun': 'https://aybk.cn/uploads/20240111/6e324792ea85322b9e4c809409333a4a.webp',
  'lucky-neko': 'https://aybk.cn/uploads/20240111/af91e5052e702d3269cad66ad9d25838.webp',
  'wild-bounty': 'https://aybk.cn/uploads/20240111/92157ad5160787fb1125b02692342a64.webp',
  'captain-bounty': 'https://aybk.cn/uploads/20240111/eaba2bf182cb77579caefa91ec68ddf9.webp',
  'qilin': 'https://aybk.cn/uploads/20240111/532b05327f8fefbbf623f61b83a41ea1.webp',
  'dragon-hunt': 'https://aybk.cn/uploads/20240111/744330ac88b1d01004d13052b28cb0f4.webp',
  'wild-heist': 'https://aybk.cn/uploads/20240111/4195f4b4ffaa4cb760b88c17af079f22.webp',
  'money-tree': 'https://aybk.cn/uploads/20240111/36057e3036558b42977c2a17e13221d4.webp',
  'fortune-ox': 'https://aybk.cn/uploads/20240111/e076276c5a70d8c7113c986cdc63a005.webp',
  'queen-bounty': 'https://aybk.cn/uploads/20240111/8929f35715848750c2b2308b1b21225f.webp',
  'gem-saviour': 'https://aybk.cn/uploads/20240111/a0cd8d19c0ea5cfe3f9fe45a903fe3e9.webp',
  'fortune-rabbit': 'https://aybk.cn/uploads/20240111/d199ae30b5cbfb28c5760a94700d05e3.webp',
  'fortune-tiger': 'https://aybk.cn/uploads/20240111/6e19464f046b49b31524bb89078fad0e.webp',
  'dragon-hunt2': 'https://aybk.cn/uploads/20240111/744330ac88b1d01004d13052b28cb0f4.webp',
  'macau-dream': 'https://aybk.cn/uploads/20240111/975f75565fb4da9ecd1a0af87afe94d3.webp',
  'snow-rush': 'https://aybk.cn/uploads/20240111/44c05bce1d2c815e53b325f2ae66e79d.webp',
  'fortune-dragon': 'https://cdn.bbrjogo.com/new-pg/B1C2AAF70813648C6A22001C7FD7318E.png',
  'candy-bonanza': 'https://aybk.cn/uploads/20240111/ff8560928c9dbb10b140a6f2584cdd15.webp',
  'ganesha-fortune': 'https://aybk.cn/uploads/20240111/acf647819a35e971042adc3642a36284.webp',
  'fortune-mouse': 'https://aybk.cn/uploads/20240111/86f5216cf29912d184ff17f272a3e6a0.webp',
  'mahjong-ways': 'https://aybk.cn/uploads/20240111/dac28515f723cbe2e191e1348b3211eb.webp',
  'speed-winner': 'https://aybk.cn/uploads/20240111/d9def69e9b27473e9b2f35cbc9a914f2.webp',
  'golden-empire': 'https://cdn.api-bet.com/game/image/square/jili/en/goldenempire.webp',
  'super-ace': 'https://cdn.api-bet.com/game/image/square/jili/en/superace.webp',
  'boxing-king': 'https://cdn.api-bet.com/game/image/square/jili/en/boxingking.webp',
  'sweet-bonanza': 'https://aybk.cn/uploads/20240111/3898751d1911ca6b998d76ee00e3495b.webp',
  'gates-olympus': 'https://aybk.cn/uploads/20240111/fb1515608ce6c7bcc32d8f70b7ecc97d.webp',
  'jdb-fish': 'https://cdn.api-bet.com/game/image/square/jdb/en/caishenfishing.webp',
}

const GAME_NAMES_PT = {
  'mahjong-ways2': 'Mahjong Ways 2',
  'treasures-aztec': 'Treasures of Aztec',
  'leprechaun': 'Leprechaun Riches',
  'lucky-neko': 'Lucky Neko',
  'wild-bounty': 'Wild Bounty Showdown',
  'captain-bounty': "Captain's Bounty",
  'qilin': 'Ways of the Qilin',
  'dragon-hunt': 'Dragon Hatch',
  'wild-heist': 'Heist Stakes',
  'money-tree': 'Prosperity Fortune Tree',
  'fortune-ox': 'Fortune Ox',
  'queen-bounty': 'Queen of Bounty',
  'gem-saviour': 'Gem Saviour',
  'fortune-rabbit': 'Fortune Rabbit',
  'fortune-tiger': 'Fortune Tiger',
  'dragon-hunt2': 'Dragon Hatch',
  'macau-dream': 'Dreams of Macau',
  'snow-rush': 'The Great Icescape',
  'fortune-dragon': 'Fortune Dragon',
  'candy-bonanza': 'Candy Bonanza',
  'ganesha-fortune': 'Ganesha Fortune',
  'fortune-mouse': 'Fortune Mouse',
  'mahjong-ways': 'Mahjong Ways',
  'speed-winner': 'Speed Winner',
  'golden-empire': 'Golden Empire',
  'super-ace': 'Super Ace',
  'boxing-king': 'Boxing King',
  'sweet-bonanza': 'Sweet Bonanza',
  'gates-olympus': 'Gates of Olympus',
  'jdb-fish': 'Caishen Fishing',
}

export const games = [
  { id: 'mahjong-ways2', name: '麻将胡了2', provider: 'pg', category: 'slots', color: '#2ecc71', hot: true },
  { id: 'treasures-aztec', name: '寻宝黄金城', provider: 'pg', category: 'slots', color: '#f39c12', hot: true },
  { id: 'leprechaun', name: '爱尔兰精灵', provider: 'pg', category: 'slots', color: '#27ae60' },
  { id: 'lucky-neko', name: '招财喵', provider: 'pg', category: 'popular', color: '#e91e63', hot: true },
  { id: 'wild-bounty', name: '赏金大对决', provider: 'pg', category: 'slots', color: '#8e44ad' },
  { id: 'captain-bounty', name: '赏金船长', provider: 'pg', category: 'slots', color: '#2980b9' },
  { id: 'qilin', name: '麒麟送宝', provider: 'pg', category: 'slots', color: '#16a085' },
  { id: 'dragon-hunt', name: '寻龙探宝', provider: 'pg', category: 'slots', color: '#c0392b' },
  { id: 'wild-heist', name: '亡灵大盗', provider: 'pg', category: 'slots', color: '#7f8c8d' },
  { id: 'money-tree', name: '黄金摇钱树', provider: 'pg', category: 'hall', color: '#f1c40f' },
  { id: 'fortune-ox', name: '十倍金牛', provider: 'pg', category: 'popular', color: '#d35400', hot: true },
  { id: 'queen-bounty', name: '赏金女王', provider: 'pg', category: 'slots', color: '#9b59b6' },
  { id: 'gem-saviour', name: '宝石传奇', provider: 'pg', category: 'slots', color: '#1abc9c' },
  { id: 'fortune-rabbit', name: '金钱兔', provider: 'pg', category: 'popular', color: '#e84393', hot: true },
  { id: 'fortune-tiger', name: '虎虎生财', provider: 'pg', category: 'popular', color: '#ff6b35', hot: true },
  { id: 'dragon-hunt2', name: '寻龙探宝2', provider: 'pg', category: 'slots', color: '#6c5ce7' },
  { id: 'macau-dream', name: '澳门壕梦', provider: 'pg', category: 'hall', color: '#fd79a8' },
  { id: 'snow-rush', name: '冰雪大冲关', provider: 'pg', category: 'slots', color: '#74b9ff' },
  { id: 'fortune-dragon', name: '金龙送宝', provider: 'pg', category: 'popular', color: '#e17055' },
  { id: 'candy-bonanza', name: '糖果派对', provider: 'pg', category: 'slots', color: '#ff7675' },
  { id: 'ganesha-fortune', name: '象财神', provider: 'pg', category: 'slots', color: '#fdcb6e' },
  { id: 'fortune-mouse', name: '鼠鼠福福', provider: 'pg', category: 'slots', color: '#a29bfe' },
  { id: 'mahjong-ways', name: '麻将胡了', provider: 'pg', category: 'popular', color: '#00b894', hot: true },
  { id: 'speed-winner', name: '极速赢家', provider: 'pg', category: 'slots', color: '#636e72' },
  { id: 'golden-empire', name: '黄金帝国', provider: 'jili', category: 'live', color: '#f39c12', hot: true },
  { id: 'super-ace', name: '超级王牌', provider: 'jili', category: 'live', color: '#e74c3c', hot: true },
  { id: 'boxing-king', name: '拳王', provider: 'jili', category: 'vivo', color: '#3498db' },
  { id: 'sweet-bonanza', name: '糖果派对', provider: 'pp', category: 'slots', color: '#e91e63' },
  { id: 'gates-olympus', name: '奥林匹斯', provider: 'pp', category: 'slots', color: '#9b59b6' },
  { id: 'jdb-fish', name: '财神捕鱼', provider: 'jdb', category: 'vivo', color: '#1abc9c' },
].map((g) => ({
  ...g,
  image: GAME_IMAGES[g.id] || '',
  namePt: GAME_NAMES_PT[g.id] || g.name,
}))

export const banners = [
  {
    id: 1,
    type: 'jili',
    title: 'JILI',
    subtitle: 'Events Everyday Rewards Everytime',
    image: 'https://aybk.cn/uploads/20240111/6e19464f046b49b31524bb89078fad0e.webp',
  },
  {
    id: 2,
    type: 'pg',
    title: 'PG SOFT',
    subtitle: 'Premium Slots Experience',
    image: 'https://aybk.cn/uploads/20240111/d199ae30b5cbfb28c5760a94700d05e3.webp',
  },
  {
    id: 3,
    type: 'promo',
    title: 'Welcome Bonus',
    subtitle: 'First Deposit +20%',
    image: 'https://aybk.cn/uploads/20240111/ff8560928c9dbb10b140a6f2584cdd15.webp',
  },
]

export const activities = [
  {
    id: 1,
    title: 'Invite Friends Rewards',
    stub: 'Invite Friends Rewards',
    titleI18n: {
      'pt-BR': 'Recompensas por Convidar Amigos',
      'zh-CN': '邀请好友奖励',
      'en-US': 'Invite Friends Rewards',
    },
    stubI18n: {
      'pt-BR': 'Convide amigos e ganhe bônus',
      'zh-CN': '邀请好友充值即可获得奖励',
      'en-US': 'Invite friends and earn bonus',
    },
    contentI18n: {
      'pt-BR': '<p>Convide amigos e recarregue R$15 ou mais para ganhar R$10 de bônus por indicação válida.</p>',
      'zh-CN': '<p>邀请好友充值 R$15 或以上，每成功邀请一位可获得 R$10 奖励。</p>',
      'en-US': '<p>Invite friends and recharge R$15 or more to earn R$10 bonus per valid referral.</p>',
    },
    image: '/static/images/jogos/ad_1.png',
    content: '<p>Invite friends and recharge R$15 or more to earn R$10 bonus per valid referral.</p>',
  },
  {
    id: 2,
    title: 'First Deposit Bonus',
    stub: 'Up to 120% on first deposit',
    titleI18n: {
      'pt-BR': 'Bônus de Primeiro Depósito',
      'zh-CN': '首存奖励',
      'en-US': 'First Deposit Bonus',
    },
    stubI18n: {
      'pt-BR': 'Até 120% no primeiro depósito',
      'zh-CN': '首存最高 120% 奖励',
      'en-US': 'Up to 120% on first deposit',
    },
    contentI18n: {
      'pt-BR': '<p>Ganhe até 120% de bônus no primeiro depósito. Complete 5x de apostas para liberar saque.</p>',
      'zh-CN': '<p>首存最高可获得 120% 奖励，完成 5 倍流水后可提现。</p>',
      'en-US': '<p>Get up to 120% bonus on your first deposit. Complete 5x wagering to unlock withdrawal.</p>',
    },
    image: '/static/images/jogos/ad_2.png',
    content: '<p>Get up to 120% bonus on your first deposit. Complete 5x wagering to unlock withdrawal.</p>',
  },
]

export const notices = [
  { id: 1, title: 'Welcome to PG Baxi', content: 'Enjoy premium slots and PIX instant deposits.', createdAt: '2026-06-01' },
  { id: 2, title: 'Maintenance Notice', content: 'System maintenance every Tuesday 03:00-04:00 BRT.', createdAt: '2026-06-15' },
]

export const cmsContents = [
  { type: 1, title: 'Telegram', content: '<p>Join our Telegram channel for 24/7 support: @pgbaxi_support</p>' },
  { type: 2, title: 'First Deposit +20%', content: '<p>First deposit bonus up to 20%. Min deposit R$ 30.</p>' },
  { type: 3, title: 'Recharge Cashback +10%', content: '<p>Get 10% cashback on every recharge above R$ 100.</p>' },
  { type: 4, title: 'Invite Program', content: '<p>Invite friends and earn R$ 10 per valid referral who deposits R$ 15+.</p>' },
  { type: 5, title: 'About Us', content: '<p>PG Baxi — premium Brazilian gaming platform with PIX payments.</p>' },
  { type: 6, title: 'Partner Program', content: '<p>Become a partner and earn 35%-70% tiered commission based on monthly net profit and active members.</p>' },
]

export const vipLevels = [
  { level: 0, name: 'Bronze', upgradeBonus: 0, singleWithdraw: 500, dayWithdraw: 2000, dayWithdrawCount: 3, dailyWithdrawLimit: 2000, withdrawFee: 2, totalRecharge: 0, totalBet: 0 },
  { level: 1, name: 'Silver', upgradeBonus: 50, singleWithdraw: 1000, dayWithdraw: 5000, dayWithdrawCount: 5, dailyWithdrawLimit: 5000, withdrawFee: 1.5, totalRecharge: 500, totalBet: 2000 },
  { level: 2, name: 'Gold', upgradeBonus: 200, singleWithdraw: 3000, dayWithdraw: 15000, dayWithdrawCount: 8, dailyWithdrawLimit: 15000, withdrawFee: 1, totalRecharge: 2000, totalBet: 10000 },
  { level: 3, name: 'Platinum', upgradeBonus: 500, singleWithdraw: 10000, dayWithdraw: 50000, dayWithdrawCount: 10, dailyWithdrawLimit: 50000, withdrawFee: 0.5, totalRecharge: 10000, totalBet: 50000 },
]

export const rechargeOptions = [
  { id: 1, money: 30, gift: 6 },
  { id: 2, money: 50, gift: 10 },
  { id: 3, money: 100, gift: 25 },
  { id: 4, money: 200, gift: 60 },
  { id: 5, money: 500, gift: 175 },
  { id: 6, money: 1000, gift: 400 },
]

export const rebates = [
  { id: 1, userId: 1, money: 12.5, memo: 'Daily rebate 5%', createdAt: '2026-06-28 08:00' },
  { id: 2, userId: 1, money: 8.0, memo: 'Weekly cashback', createdAt: '2026-06-21 08:00' },
]

export const bets = [
  { id: 1, userId: 1, gameName: 'Fortune Tiger', betAmount: 10, netAmount: 25, createdAt: '2026-06-28 15:30' },
  { id: 2, userId: 1, gameName: 'Mahjong Ways', betAmount: 20, netAmount: -15, createdAt: '2026-06-28 14:10' },
  { id: 3, userId: 1, gameName: 'Fortune Rabbit', betAmount: 5, netAmount: 0, createdAt: '2026-06-27 20:00' },
]

export const referrals = [
  { id: 1, userId: 2, referrerId: 1, tier: 1, username: 'user_a', phone: '+55 11 90001-0001', totalRecharge: 150, totalBet: 320, createdAt: '2026-06-10' },
  { id: 2, userId: 3, referrerId: 1, tier: 1, username: 'user_b', phone: '+55 11 90002-0002', totalRecharge: 80, totalBet: 200, createdAt: '2026-06-12' },
  { id: 3, userId: 4, referrerId: 2, tier: 2, username: 'user_c', phone: '+55 11 90003-0003', totalRecharge: 50, totalBet: 100, createdAt: '2026-06-15' },
]
