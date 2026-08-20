import dotenv from 'dotenv'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
dotenv.config({ path: path.join(__dirname, '../.env') })

const url = 'https://api.xinghui.bet/merchant/username/list_v2?page=1&size=1&username='

async function probe(token, label) {
  const res = await fetch(url, {
    headers: {
      Authorization: token.startsWith('Bearer ') ? token : `Bearer ${token}`,
      Accept: 'application/json',
    },
  })
  const text = await res.text()
  console.log(label, res.status, text.slice(0, 250))
}

await probe('invalidtoken', 'bad')
await probe(process.env.MERCHANT_API_TOKEN, 'env token')

const login = await fetch('https://api.xinghui.bet/merchant/passport/login_v2', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
  body: JSON.stringify({
    account: process.env.MERCHANT_LOGIN_ACCOUNT || 'qsnjt001',
    password: process.env.MERCHANT_LOGIN_PASSWORD || 'Woainiwei1',
    sign: process.env.MERCHANT_LOGIN_SIGN || '9c2cae7c867be96feb34e8dd5df78d20',
  }),
})
const loginJson = await login.json()
console.log('login', JSON.stringify(loginJson).slice(0, 200))
if (loginJson?.data?.access_token) {
  await probe(loginJson.data.access_token, 'fresh token')
}
