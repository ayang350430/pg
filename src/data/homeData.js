export const FEATURED_PROVIDER_ID = 'pg'
export const HOT_PROVIDER_IDS = ['pg']
/** 经典游戏上方横滑大卡（仅 PG） */
export const CLASSIC_SCROLL_IDS = ['pg']
export const CLASSIC_GRID_IDS = []
export const PG_ONLY_PROVIDER_ID = 'pg'

export const providerPromoKeys = {
  pg: 'home.promo.pg',
  cq9: 'home.promo.cq9',
  pp: 'home.promo.pp',
  jili: 'home.promo.jili',
  jdb: 'home.promo.jdb',
  fc: 'home.promo.fc',
  lgd: 'home.promo.lgd',
}

/** 经典游戏上方大卡 */
export const providerBannerImages = {
  pp: '/images/home/kff00000025112756.webp',
  pg: '/static/home/pg-entry-scene.png?v=2',
  cq9: '/images/home/kff00000468910912.webp',
  jili: '/images/home/kcc0000058868081.webp',
  jdb: '/images/home/kff00000468910912.webp',
  fc: '/images/home/kff00000251754970.webp',
}

/** 经典游戏下方小卡 */
export const providerGridImages = {
  cq9: '/images/home/kff00000434671400.webp',
  jili: '/images/home/kff00000251754970.webp',
  pp: '/images/home/kcc00000503596901.webp',
  pg: '/images/home/kff00000249056621.webp',
}

/** 厂商卡片副标题（6C 风格） */
export const providerCardSubtitles = {
  pp: '千倍爆金 财富无限',
  pg: '正版电子 巨额奖池',
  cq9: '一炮全屏 爆分无忧',
  jili: '捕鱼街机 应有尽有',
  jdb: '原创精品 稳定流畅',
  fc: '经典玩法 轻松上手',
}

export const providers = [
  { id: 'pg', label: 'PG', color: '#c0392b' },
]

export const homeGames = [
  { id: 'mahjong-ways2', name: '麻将胡了2', provider: 'pg', color: '#2ecc71' },
  { id: 'treasures-aztec', name: '寻宝黄金城', provider: 'pg', color: '#f39c12' },
  { id: 'leprechaun', name: '爱尔兰精灵', provider: 'pg', color: '#27ae60' },
  { id: 'lucky-neko', name: '招财喵', provider: 'pg', color: '#e91e63' },
  { id: 'wild-bounty', name: '赏金大对决', provider: 'pg', color: '#8e44ad' },
  { id: 'captain-bounty', name: '赏金船长', provider: 'pg', color: '#2980b9' },
  { id: 'qilin', name: '麒麟送宝', provider: 'pg', color: '#16a085' },
  { id: 'dragon-hunt', name: '寻龙探宝', provider: 'pg', color: '#c0392b' },
  { id: 'wild-heist', name: '亡灵大盗', provider: 'pg', color: '#7f8c8d' },
  { id: 'money-tree', name: '黄金摇钱树', provider: 'pg', color: '#f1c40f' },
  { id: 'fortune-ox', name: '十倍金牛', provider: 'pg', color: '#d35400' },
  { id: 'queen-bounty', name: '赏金女王', provider: 'pg', color: '#9b59b6' },
  { id: 'gem-saviour', name: '宝石传奇', provider: 'pg', color: '#1abc9c' },
  { id: 'fortune-rabbit', name: '金钱兔', provider: 'pg', color: '#e84393' },
  { id: 'fortune-tiger', name: '虎虎生财', provider: 'pg', color: '#ff6b35' },
  { id: 'dragon-hunt2', name: '寻龙探宝2', provider: 'pg', color: '#6c5ce7' },
  { id: 'macau-dream', name: '澳门壕梦', provider: 'pg', color: '#fd79a8' },
  { id: 'snow-rush', name: '冰雪大冲关', provider: 'pg', color: '#74b9ff' },
  { id: 'fortune-dragon', name: '金龙送宝', provider: 'pg', color: '#e17055' },
  { id: 'candy-bonanza', name: '糖果派对', provider: 'pg', color: '#ff7675' },
  { id: 'ganesha-fortune', name: '象财神', provider: 'pg', color: '#fdcb6e' },
  { id: 'fortune-mouse', name: '鼠鼠福福', provider: 'pg', color: '#a29bfe' },
  { id: 'mahjong-ways', name: '麻将胡了', provider: 'pg', color: '#00b894' },
  { id: 'speed-winner', name: '极速赢家', provider: 'pg', color: '#636e72' },
  { id: 'golden-empire', name: '黄金帝国', provider: 'jili', color: '#f39c12' },
  { id: 'super-ace', name: '超级王牌', provider: 'jili', color: '#e74c3c' },
  { id: 'boxing-king', name: '拳王', provider: 'jili', color: '#3498db' },
  { id: 'sweet-bonanza', name: '糖果派对', provider: 'pp', color: '#e91e63' },
  { id: 'gates-olympus', name: '奥林匹斯', provider: 'pp', color: '#9b59b6' },
  { id: 'jdb-fish', name: '财神捕鱼', provider: 'jdb', color: '#1abc9c' },
]

export const homeBanners = [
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
