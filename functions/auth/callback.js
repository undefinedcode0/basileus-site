import { SESSION, SESSION_SECONDS, STATE, configured, cookie, readCookie, redirect, seal } from '../_session.js'

const API = 'https://discord.com/api/v10'
const MANAGE = 0x8n | 0x20n
const MAX_GUILDS = 100

async function discord(path, init) {
  const res = await fetch(API + path, { ...init, signal: AbortSignal.timeout(8000) })
  if (!res.ok) throw new Error(`discord ${path} returned ${res.status}`)
  return res.json()
}

export async function onRequestGet({ request, env }) {
  if (!configured(env)) return new Response('dashboard is not configured', { status: 503 })
  const url = new URL(request.url)
  const clearState = cookie(STATE, '', 0)
  const code = url.searchParams.get('code')
  const state = url.searchParams.get('state')
  if (!code || !state || state !== readCookie(request, STATE)) return redirect('/dashboard?error=login', [clearState])

  try {
    const token = await discord('/oauth2/token', {
      method: 'POST',
      body: new URLSearchParams({
        client_id: env.DISCORD_CLIENT_ID,
        client_secret: env.DISCORD_CLIENT_SECRET,
        grant_type: 'authorization_code',
        code,
        redirect_uri: url.origin + url.pathname,
      }),
    })
    const auth = { headers: { authorization: `Bearer ${token.access_token}` } }
    const [user, guilds] = await Promise.all([discord('/users/@me', auth), discord('/users/@me/guilds', auth)])
    const ids = guilds
      .filter((g) => g.owner || BigInt(g.permissions) & MANAGE)
      .map((g) => g.id)
      .slice(0, MAX_GUILDS)
    const session = await seal({ uid: user.id, name: user.username, guilds: ids }, env.SESSION_KEY)
    return redirect('/dashboard', [clearState, cookie(SESSION, session, SESSION_SECONDS)])
  } catch (err) {
    console.error('login failed:', err)
    return redirect('/dashboard?error=login', [clearState])
  }
}
