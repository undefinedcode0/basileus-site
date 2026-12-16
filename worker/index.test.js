import { test } from 'node:test'
import assert from 'node:assert/strict'
import worker from './index.js'

const user = '111111111111111111'
const settings = '/guilds/333333333333333333/settings'

function setup(respond = () => new Response('{"ok":true}')) {
  const sent = []
  const env = {
    DASHBOARD_SECRET: 's'.repeat(32),
    BOT: { fetch: async (url, init) => (sent.push({ url, ...init }), respond()) },
  }
  const call = (path, { headers = { 'x-user-id': user }, ...init } = {}) =>
    worker.fetch(new Request('https://internal' + path, { headers, ...init }), env)
  return { call, env, sent }
}

test('only the api routes reach the bot', async () => {
  const s = setup()
  for (const [path, method] of [['/', 'GET'], ['/ping', 'GET'], ['/guilds', 'POST'], [settings, 'DELETE'], [settings + '/x', 'GET']]) {
    assert.equal((await s.call(path, { method })).status, 404)
  }
  assert.equal(s.sent.length, 0)
})

test('headers are rebuilt and the guild query is filtered', async () => {
  const s = setup()
  await s.call(`/guilds?ids=${user},junk&extra=1`, { headers: { 'x-user-id': user, authorization: 'Bearer evil', cookie: 'a=b' } })
  assert.equal(s.sent[0].url, `http://localhost:8788/guilds?ids=${user}`)
  assert.deepEqual(s.sent[0].headers, { authorization: `Bearer ${'s'.repeat(32)}`, 'x-user-id': user })
})

test('a patch is forwarded with its body, and large ones are not', async () => {
  const s = setup()
  const headers = { 'x-user-id': user, 'content-type': 'application/json' }
  assert.equal((await s.call(settings, { method: 'PATCH', headers, body: '{"adFilter":true}' })).status, 200)
  assert.equal(new TextDecoder().decode(s.sent[0].body), '{"adFilter":true}')
  assert.equal((await s.call(settings, { method: 'PATCH', headers, body: 'x'.repeat(3000) })).status, 413)
  assert.equal(s.sent.length, 1)
})

test('bad user id and missing secret are refused', async () => {
  const s = setup()
  assert.equal((await s.call(settings, { headers: {} })).status, 400)
  delete s.env.DASHBOARD_SECRET
  assert.equal((await s.call(settings)).status, 503)
  assert.equal(s.sent.length, 0)
})

test('bot status passes through, except 401 and failures', async (t) => {
  t.mock.method(console, 'error', () => {})
  assert.equal((await setup(() => new Response('{}', { status: 429 })).call(settings)).status, 429)
  assert.equal((await setup(() => new Response('{}', { status: 401 })).call(settings)).status, 502)
  assert.equal((await setup(() => { throw new Error('down') }).call(settings)).status, 502)
})
