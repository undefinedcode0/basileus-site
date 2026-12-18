const BOT = 'http://localhost:8788'
const SNOWFLAKE = /^\d{17,20}$/
const SETTINGS = /^\/guilds\/\d{17,20}\/(settings|logs|words|cases|transcripts|actions|access)$/
const MAX_BODY = 2048
const MAX_GUILD_IDS = 200
const TIMEOUT_MS = 8000

const reply = (status, body) =>
  new Response(body, { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } })

const fail = (status, error) => reply(status, JSON.stringify({ error }))

function botPath(method, url) {
  if (url.pathname === '/guilds' && method === 'GET') {
    const ids = (url.searchParams.get('ids') ?? '').split(',').filter((id) => SNOWFLAKE.test(id))
    return `/guilds?ids=${ids.slice(0, MAX_GUILD_IDS).join(',')}`
  }
  if (SETTINGS.test(url.pathname) && (method === 'GET' || method === 'PATCH')) {
    return /\/(cases|transcripts)$/.test(url.pathname) ? url.pathname + url.search : url.pathname
  }
  return null
}

export default {
  async fetch(request, env) {
    if (!env.DASHBOARD_SECRET) return fail(503, 'not configured')

    const path = botPath(request.method, new URL(request.url))
    if (!path) return fail(404, 'not found')

    const userId = request.headers.get('x-user-id') ?? ''
    if (!SNOWFLAKE.test(userId)) return fail(400, 'bad user id')
    if (env.LIMITER && !(await env.LIMITER.limit({ key: userId })).success) return fail(429, 'slow down')

    const headers = { authorization: `Bearer ${env.DASHBOARD_SECRET}`, 'x-user-id': userId }
    let body
    if (request.method === 'PATCH') {
      body = await request.arrayBuffer()
      if (body.byteLength > MAX_BODY) return fail(413, 'body too large')
      headers['content-type'] = request.headers.get('content-type') ?? ''
    }

    try {
      const res = await env.BOT.fetch(BOT + path, {
        method: request.method,
        headers,
        body,
        redirect: 'manual',
        signal: AbortSignal.timeout(TIMEOUT_MS),
      })
      // a 401 here means the two secrets differ, not that the visitor is logged out
      if (res.status === 401) {
        console.error('bot rejected DASHBOARD_SECRET')
        return fail(502, 'bot unavailable')
      }
      return reply(res.status, await res.text())
    } catch (err) {
      console.error('bot request failed:', err)
      return fail(502, 'bot unavailable')
    }
  },
}
