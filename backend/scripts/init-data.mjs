import fs from 'node:fs'
import bcrypt from 'bcryptjs'
import { writeJson, DATA_DIR } from '../json-store.mjs'
import {
  providers,
  games,
  banners,
  activities,
  notices,
  cmsContents,
  vipLevels,
  rechargeOptions,
  rebates,
  bets,
  referrals,
} from './seed-data.mjs'

async function main() {
  fs.mkdirSync(DATA_DIR, { recursive: true })
  const passwordHash = await bcrypt.hash('123456', 10)
  writeJson('users.json', [{
    id: 1,
    username: 'demo',
    passwordHash,
    phone: '+55 11 99999-0000',
    vipLevel: 1,
    memberSince: '2026-01-15',
    balance: 1288.5,
    gameBalance: 500,
    totalRecharge: 800,
    totalBet: 3500,
    inviteCode: 'DEMO001',
    pixBound: true,
    payerCPF: '12345678901',
    payerEmail: 'demo@pgbaxi.com',
    payerFirstName: 'Demo',
    payerLastName: 'User',
    payerPhone: '+5511999990000',
    pixKey: '12345678901',
    pixType: 'cpf',
    usdtAddress: 'TDemoUserUsdtWithdrawAddress123456',
    usdtBound: true,
    upgradeBonusClaimed: [0, 1],
  }])
  writeJson('deposit-orders.json', [])
  writeJson('withdraw-orders.json', [])
  writeJson('processed-txs.json', [])
  writeJson('tokens.json', {})
  writeJson('games.json', games)
  writeJson('providers.json', providers)
  writeJson('banners.json', banners)
  writeJson('activities.json', activities)
  writeJson('notices.json', notices)
  writeJson('cms.json', cmsContents)
  writeJson('vip.json', vipLevels)
  writeJson('recharge-options.json', rechargeOptions)
  writeJson('rebates.json', rebates)
  writeJson('bets.json', bets)
  writeJson('referrals.json', referrals)
  writeJson('transactions.json', [
    { id: 1, userId: 1, type: 'deposit', amount: 100, status: 'completed', createdAt: '2026-06-28 14:30' },
    { id: 2, userId: 1, type: 'withdraw', amount: 50, status: 'completed', createdAt: '2026-06-27 10:15' },
  ])
  console.log('JSON data initialized in', DATA_DIR)
}

main()
