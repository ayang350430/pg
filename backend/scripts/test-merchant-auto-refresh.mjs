import dotenv from 'dotenv'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { config } from '../config.mjs'
import { hydrateMerchantApiSettings } from '../services/merchantSettings.mjs'
import { listMerchantMembers } from '../services/merchantRtp.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
dotenv.config({ path: path.join(__dirname, '../.env') })

await hydrateMerchantApiSettings()
config.merchantApi.token = 'expired-token-for-test'

const res = await listMerchantMembers({ page: 1, size: 10, username: 'demo' })
console.log('list ok', res.ok, res.message || `items ${res.list?.length}`)
console.log('token refreshed prefix', String(config.merchantApi.token).slice(0, 24))
