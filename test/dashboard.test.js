import { test } from 'node:test'
import assert from 'node:assert/strict'
import { SESSION, readSession, seal } from '../functions/_session.js'
import { onRequest } from '../functions/api/dash/[[path]].js'
import { onRequestGet as login } from '../functions/auth/login.js'
import { onRequestGet as callback } from '../functions/auth/callback.js'

const site = 'https://basileus.pages.dev'
const env = { DISCORD_CLIENT_ID: '1', DISCORD_CLIENT_SECRET: 'x', SESSION_KEY: 'k'.repeat(32) }
const user = { uid: '111111111111111111', name: 'admin', guilds: ['333333333333333333'] }
const settings = '/api/dash/guilds/333333333333333333/settings'

const request = (path, { session, ...init } = {}) =>
  new Request(site + path, { ...init, headers: { ...(session ? { cookie: `${SESSION}=${session}` } : {}), ...init.headers } })

test('a session is read back, and tampering or expiry kills it', async () => {
  const token = await seal(user, env.SESSION_KEY)
  assert.equal((await readSession(request('/', { session: token }), env)).uid, user.uid)
  const forged = Buffer.from(JSON.stringify({ ...user, uid: '2', exp: Date.now() * 2 })).toString('base64url')
  assert.equal(await readSession(request('/', { session: `${forged}.${token.split('.')[1]}` }), env), null)
  assert.equal(await readSession(request('/', { session: token }), env, Date.now() + 3_700_000), null)
})

test('the api needs a session, and writes need our origin', async () => {
  const sent = []
  const DASHBOARD = { fetch: async (url, init) => (sent.push({ url: String(url), ...init }), Response.json({ guilds: [] })) }
  const call = async (path, init) => onRequest({ request: request(path, init), env: { ...env, DASHBOARD } })
  const session = await seal(user, env.SESSION_KEY)

  assert.equal((await call('/api/dash/guilds')).status, 401)
  assert.equal((await call(settings, { session, method: 'PATCH', body: '{}' })).status, 403)
  assert.equal((await call(settings, { session, method: 'PATCH', body: '{}', headers: { origin: 'https://evil.test' } })).status, 403)
  assert.equal(sent.length, 0)

  assert.equal((await (await call('/api/dash/guilds?ids=999999999999999999', { session })).json()).name, 'admin')
  assert.equal(sent[0].url, `https://dashboard.internal/guilds?ids=${user.guilds[0]}`)
  await call(settings, { session, method: 'PATCH', body: '{}', headers: { origin: site, 'x-user-id': '2' } })
  assert.equal(sent[1].headers['x-user-id'], user.uid)
})

test('login state must match, and only manageable servers are kept', async (t) => {
  const start = login({ request: request('/auth/login'), env })
  const state = new URL(start.headers.get('location')).searchParams.get('state')
  const replies = {
    '/oauth2/token': { access_token: 't' },
    '/users/@me': { id: user.uid, username: 'admin' },
    '/users/@me/guilds': [
      { id: 'a', permissions: '32' },
      { id: 'b', permissions: '8' },
      { id: 'c', permissions: '2048' },
      { id: 'd', permissions: '0', owner: true },
    ],
  }
  const fetched = t.mock.method(globalThis, 'fetch', async (url) => Response.json(replies[String(url).split('/api/v10')[1]]))
  const run = (given) =>
    callback({ request: request(`/auth/callback?code=c&state=${given}`, { headers: { cookie: `__Host-state=${state}` } }), env })

  assert.equal((await run('wrong')).headers.get('location'), '/dashboard?error=login')
  assert.equal(fetched.mock.callCount(), 0)

  const res = await run(state)
  assert.equal(res.headers.get('location'), '/dashboard')
  const token = res.headers.getSetCookie().find((c) => c.startsWith(SESSION)).split(';')[0].slice(SESSION.length + 1)
  assert.deepEqual((await readSession(request('/', { session: token }), env)).guilds, ['a', 'b', 'd'])
})
