/**
 * 从 接口列表_ALL.xlsx 解析「美元 USD」线路（星汇无 USDT 游戏币，USD 与 USDT 1:1 对接）
 * 用法: node scripts/parse-interface-xlsx.mjs [xlsx路径]
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const xlsxPath = process.argv[2] || path.join(__dirname, 'iface.zip')
const extractDir = path.join(__dirname, '_xlsx_extract')
const sheetPath = path.join(extractDir, 'xl/worksheets/sheet1.xml')

if (!fs.existsSync(sheetPath)) {
  console.error('请先解压 xlsx 到 scripts/_xlsx_extract（或运行 copy iface.zip）')
  process.exit(1)
}

const xml = fs.readFileSync(sheetPath, 'utf8')
const rowRe = /<row r="(\d+)">([\s\S]*?)<\/row>/g
const cellRe = /<c r="([ABC])\d+"[^>]*><v>([^<]*)<\/v><\/c>/g

const usdRows = []
let m
while ((m = rowRe.exec(xml))) {
  const rowNum = m[1]
  if (rowNum === '1') continue
  const cells = {}
  let cm
  while ((cm = cellRe.exec(m[2]))) cells[cm[1]] = cm[2]
  const name = cells.A || ''
  const code = cells.B || ''
  const currency = cells.C || ''
  if (/USD|美元/.test(currency)) usdRows.push({ name, code, currency })
}

const byCode = new Map()
for (const row of usdRows) {
  if (!byCode.has(row.code)) byCode.set(row.code, row)
}

const out = {
  note: '星汇平台无 USDT 游戏接口；清单中 USD（美元）线路与 USDT 按 1:1 使用',
  source: path.basename(xlsxPath),
  usdRowCount: usdRows.length,
  uniqueCodes: [...byCode.keys()].sort(),
  providers: [...byCode.values()].sort((a, b) => a.code.localeCompare(b.code)),
}

const outPath = path.join(__dirname, '../data/usd-api-codes.json')
fs.mkdirSync(path.dirname(outPath), { recursive: true })
fs.writeFileSync(outPath, JSON.stringify(out, null, 2), 'utf8')
console.log(`已写入 ${out.uniqueCodes.length} 个 USD 接口代码 → ${outPath}`)
