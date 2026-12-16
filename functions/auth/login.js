import { STATE, configured, cookie, redirect } from '../_session.js'

export function onRequestGet({ request, env }) {
  if (!configured(env)) return new Response('dashboard is not configured', { status: 503 })
  const state = crypto.randomUUID()
  const query = new URLSearchParams({
    client_id: env.DISCORD_CLIENT_ID,
    redirect_uri: new URL('/auth/callback', request.url).href,
    response_type: 'code',
    scope: 'identify guilds',
    state,
  })
  return redirect(`https://discord.com/oauth2/authorize?${query}`, [cookie(STATE, state, 600)])
}
