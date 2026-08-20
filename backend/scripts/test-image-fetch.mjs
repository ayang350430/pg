import { query } from '../db.mjs'
import { fetchProxiedImage } from '../services/mediaProxy.mjs'

const filter = process.argv[2] || "image != ''"
const rows = await query(`SELECT id, image FROM games WHERE ${filter} LIMIT 20`)
for (const row of rows) {
  try {
    const r = await fetchProxiedImage(row.image)
    console.log('OK', row.id, row.image.slice(0, 70), r.buffer.length)
  } catch (e) {
    console.log('FAIL', row.id, row.image.slice(0, 70), e.message)
  }
}
