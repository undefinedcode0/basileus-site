import { SESSION, cookie, sameOrigin } from '../_session.js'

export function onRequestPost({ request }) {
  if (!sameOrigin(request)) return new Response(null, { status: 403 })
  return new Response(null, { status: 204, headers: { 'set-cookie': cookie(SESSION, '', 0) } })
}
