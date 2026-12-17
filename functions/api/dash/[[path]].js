import { readSession, sameOrigin } from '../../_session.js'

const PREFIX = '/api/dash'

const fail = (status, error) => Response.json({ error }, { status, headers: { 'cache-control': 'no-store' } })

export async function onRequest({ request, env }) {
  if (request.method !== 'GET' && request.method !== 'PATCH') return fail(405, 'method not allowed')
  if (request.method === 'PATCH' && !sameOrigin(request)) return fail(403, 'bad origin')

  const session = await readSession(request, env)
  if (!session) return fail(401, 'log in again')

  const { pathname, search } = new URL(request.url)
  const path = pathname.slice(PREFIX.length)
  const listing = path === '/guilds' && request.method === 'GET'
  const target = new URL(listing ? `/guilds?ids=${session.guilds.join(',')}` : path + search, 'https://dashboard.internal')

  const headers = { 'x-user-id': session.uid }
  if (request.method === 'PATCH') headers['content-type'] = request.headers.get('content-type') ?? ''

  const res = await env.DASHBOARD.fetch(target, {
    method: request.method,
    headers,
    body: request.method === 'PATCH' ? await request.arrayBuffer() : undefined,
  })
  if (!listing || !res.ok) return res
  const { guilds } = await res.json()
  return Response.json({ name: session.name, guilds }, { headers: { 'cache-control': 'no-store' } })
}
