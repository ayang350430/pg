/** 默认佣金档位（可被后台配置覆盖，见 /api/partnership/config） */
export const partnershipCommissionTiers = [
  { profitMin: 1, profitMax: 30000, members: 5, rate: 35 },
  { profitMin: 30001, profitMax: 100000, members: 5, rate: 40 },
  { profitMin: 100001, profitMax: 300000, members: 10, rate: 45 },
  { profitMin: 300001, profitMax: 500000, members: 10, rate: 50 },
  { profitMin: 500001, profitMax: 1000000, members: 15, rate: 55 },
  { profitMin: 1000001, profitMax: 1500000, members: 15, rate: 60 },
  { profitMin: 1500001, profitMax: 3000000, members: 30, rate: 65 },
  { profitMin: 3000001, profitMax: null, members: 30, rate: 70 },
]

/** 财务报表字段 key（合营大厅） */
export const partnershipFinanceRows = [
  ['depositAmount', 'withdrawAmount'],
  ['betTurnover', 'totalWinLoss'],
  ['promoAmount', 'rebateAmount'],
  ['platformFee', 'fundFee'],
  ['supportBonus', 'commissionAmount'],
  ['extraBonus', 'handlingFee'],
  ['lastMonthBalance', 'netProfit'],
]

export const PARTNERSHIP_SEEN_KEY = 'pg_partnership_seen'
