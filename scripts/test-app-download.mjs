import { detectPlatform, isStandaloneApp } from '../src/utils/platform.js'

function assert(name, cond) {
  if (!cond) throw new Error(`FAIL: ${name}`)
  console.log(`PASS: ${name}`)
}

function withUa(ua, fn) {
  const nav = globalThis.navigator
  const prev = nav?.userAgent
  Object.defineProperty(globalThis, 'navigator', {
    value: { userAgent: ua },
    configurable: true,
  })
  try {
    fn()
  } finally {
    Object.defineProperty(globalThis, 'navigator', {
      value: { userAgent: prev || '' },
      configurable: true,
    })
  }
}

withUa('Mozilla/5.0 (Linux; Android 14; Pixel) AppleWebKit/537.36', () => {
  assert('android ua', detectPlatform() === 'android')
})

withUa('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)', () => {
  assert('ios ua', detectPlatform() === 'ios')
})

withUa('Mozilla/5.0 (Windows NT 10.0; Win64; x64)', () => {
  assert('desktop ua', detectPlatform() === 'desktop')
})

assert('standalone default false', isStandaloneApp() === false)

console.log('All platform tests passed')
