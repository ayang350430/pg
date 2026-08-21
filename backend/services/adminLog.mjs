import { appendFile, mkdir, rename, stat, readFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { inspect } from 'node:util'
import { fileURLToPath } from 'node:url'

const LOG_DIR = join(dirname(fileURLToPath(import.meta.url)), '../logs')
const LOG_FILE = join(LOG_DIR, 'console.log')
const MAX_FILE_BYTES = 8 * 1024 * 1024
const MAX_MEMORY = 4000
const MAX_LINE = 4000

const LEVELS = new Set(['debug', 'info', 'warn', 'error'])
const SKIP = /\[admin-log\]|\/admin\/logs\b/i

let seq = 0
const buffer = []
let writeQueue = Promise.resolve()
let installed = false

function formatArg(arg) {
  if (typeof arg === 'string') return arg
  if (arg instanceof Error) return arg.stack || arg.message || String(arg)
  try {
    return inspect(arg, { depth: 4, breakLength: 140, maxArrayLength: 40, colors: false })
  } catch {
    return String(arg)
  }
}

function redact(text) {
  return String(text || '')
    .replace(/(Bearer\s+)[A-Za-z0-9._~+/-]+=*/gi, '$1***')
    .replace(/("?(?:password|passwd|secretKey|secret|privateKey|platformPublicKey|token)"?\s*[:=]\s*")[^"]*/gi, '$1***')
}

function pushEntry(level, message, time = new Date().toISOString()) {
  const entry = {
    id: ++seq,
    time,
    level: LEVELS.has(level) ? level : 'info',
    message: redact(message).slice(0, MAX_LINE),
  }
  buffer.push(entry)
  if (buffer.length > MAX_MEMORY) buffer.splice(0, buffer.length - MAX_MEMORY)
  return entry
}

async function rotateIfNeeded() {
  try {
    const st = await stat(LOG_FILE)
    if (st.size <= MAX_FILE_BYTES) return
    await rename(LOG_FILE, `${LOG_FILE}.1`).catch(() => {})
  } catch {
    /* no file yet */
  }
}

function enqueueWrite(entry) {
  writeQueue = writeQueue
    .then(async () => {
      await mkdir(LOG_DIR, { recursive: true })
      await rotateIfNeeded()
      await appendFile(LOG_FILE, `${entry.time} [${entry.level}] ${entry.message}\n`)
    })
    .catch(() => {})
}

function capture(level, args) {
  const message = args.map(formatArg).join(' ')
  if (SKIP.test(message)) return
  const entry = pushEntry(level === 'log' ? 'info' : level, message)
  enqueueWrite(entry)
}

export function installConsoleCapture() {
  if (installed) return
  installed = true
  for (const level of ['log', 'info', 'warn', 'error', 'debug']) {
    const orig = typeof console[level] === 'function'
      ? console[level].bind(console)
      : console.log.bind(console)
    console[level] = (...args) => {
      orig(...args)
      try {
        capture(level, args)
      } catch {
        /* ignore */
      }
    }
  }
}

export function listConsoleLogs({ level = '', q = '', limit = 300 } = {}) {
  const max = Math.min(800, Math.max(20, Number(limit) || 300))
  const lv = String(level || '').trim().toLowerCase()
  const needle = String(q || '').trim().toLowerCase()
  let items = buffer
  if (lv && LEVELS.has(lv)) items = items.filter((row) => row.level === lv)
  if (needle) items = items.filter((row) => row.message.toLowerCase().includes(needle))
  return items.slice(-max).reverse()
}

export function consoleLogMeta() {
  return {
    total: buffer.length,
    newestId: buffer.at(-1)?.id || 0,
  }
}

export function clearConsoleLogs() {
  buffer.length = 0
}

async function hydrateFromFile() {
  try {
    const text = await readFile(LOG_FILE, 'utf8')
    const lines = text.split('\n')
    const start = Math.max(0, lines.length - MAX_MEMORY)
    for (let i = start; i < lines.length; i += 1) {
      const line = lines[i].trim()
      if (!line) continue
      const match = line.match(/^(\S+)\s+\[(\w+)\]\s([\s\S]*)$/)
      if (!match) {
        pushEntry('info', line)
        continue
      }
      pushEntry(match[2], match[3], match[1])
    }
  } catch {
    /* first run */
  }
}

installConsoleCapture()
hydrateFromFile().catch(() => {})
