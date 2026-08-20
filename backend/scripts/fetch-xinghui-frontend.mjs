const res = await fetch('https://agent.xinghui.bet/', {
  headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
})
console.log('status', res.status, 'url', res.url)
const html = await res.text()
console.log(html.slice(0, 800))
const js = [...html.matchAll(/src="([^"]+\.js[^"]*)"/g)].map((m) => m[1])
console.log('js files', js.slice(0, 10))

for (const src of js.slice(0, 3)) {
  const u = src.startsWith('http') ? src : new URL(src, res.url).href
  const r = await fetch(u, { headers: { 'User-Agent': 'Mozilla/5.0' } })
  const code = await r.text()
  if (/login_v2|sign|passport/.test(code)) {
    console.log('\n--- found in', u)
    for (const line of code.split('\n')) {
      if (/login_v2|sign|passport|md5|MD5/.test(line)) console.log(line.slice(0, 200))
    }
  }
}
