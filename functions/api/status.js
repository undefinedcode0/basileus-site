import { addSample } from '../_history.js'

const KEY = 'summary'
const STALE_MS = 6 * 60_000
const MAX_BODY = 8192
const STATUSES = new Set(['up', 'down', 'pending', 'maintenance'])

const json = (body, init = {}) =>
  new Response(JSON.stringify(body), {
    ...init,
    headers: { 'content-type': 'application/json; charset=utf-8', ...init.headers },
  })

async function sameToken(given, expected) {
  const enc = new TextEncoder()
  const [a, b] = await Promise.all([
    crypto.subtle.digest('SHA-256', enc.encode(given)),
    crypto.subtle.digest('SHA-256', enc.encode(expected)),
  ])
  return crypto.subtle.timingSafeEqual(a, b)
}

const num = (v, min, max) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : null)

function sanitize(input) {
  if (!input || !Array.isArray(input.monitors) || input.monitors.length > 20) return null
  const monitors = []
  for (const m of input.monitors) {
    if (!m || typeof m.name !== 'string' || !m.name || m.name.length > 60 || !STATUSES.has(m.status)) return null
    const worst = STATUSES.has(m.worst) ? m.worst : m.status
    monitors.push({ name: m.name, status: m.status, worst, uptime24: num(m.uptime24, 0, 100), ping: num(m.ping, 0, 600_000) })
  }
  return monitors
}

async function previousHistory(env) {
  const old = new Map()
  try {
    const raw = await env.STATUS.get(KEY)
    for (const m of (raw ? JSON.parse(raw) : null)?.monitors ?? []) {
      if (m && typeof m.name === 'string') old.set(m.name, m.history)
    }
  } catch {}
  return old
}

export async function onRequestGet({ env }) {
  const raw = await env.STATUS.get(KEY)
  const headers = { 'cache-control': 'public, max-age=30' }
  if (!raw) return json({ stale: true, updated: null, monitors: [] }, { headers })
  const data = JSON.parse(raw)
  return json({ ...data, stale: Date.now() - data.updated > STALE_MS }, { headers })
}

export async function onRequestPut({ request, env }) {
  if (!env.STATUS_TOKEN) return json({ error: 'not configured' }, { status: 503 })
  const auth = request.headers.get('authorization') ?? ''
  if (!auth.startsWith('Bearer ') || !(await sameToken(auth.slice(7), env.STATUS_TOKEN))) {
    return json({ error: 'unauthorized' }, { status: 401 })
  }
  const text = await request.text()
  if (text.length > MAX_BODY) return json({ error: 'too large' }, { status: 413 })
  let monitors
  try {
    monitors = sanitize(JSON.parse(text))
  } catch {
    monitors = null
  }
  if (!monitors) return json({ error: 'bad body' }, { status: 400 })
  const now = Date.now()
  const old = await previousHistory(env)
  // the graph records the worst status since the last push, the label shows the current one
  const withHistory = monitors.map(({ worst, ...m }) => ({ ...m, history: addSample(old.get(m.name), { ...m, status: worst }, now) }))
  await env.STATUS.put(KEY, JSON.stringify({ updated: now, monitors: withHistory }))
  return new Response(null, { status: 204 })
}
