export const SESSION = '__Host-session'
export const STATE = '__Host-state'
export const SESSION_SECONDS = 3600

const enc = new TextEncoder()
const b64 = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const unb64 = (text) => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))

const hmacKey = (secret) =>
  crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify'])

export const configured = (env) => !!env.DISCORD_CLIENT_ID && !!env.DISCORD_CLIENT_SECRET && env.SESSION_KEY?.length >= 32

export const cookie = (name, value, maxAge) => `${name}=${value}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Lax`

export function readCookie(request, name) {
  for (const part of (request.headers.get('cookie') ?? '').split(';')) {
    const at = part.indexOf('=')
    if (part.slice(0, at).trim() === name) return part.slice(at + 1).trim()
  }
  return ''
}

export async function seal(data, secret, now = Date.now()) {
  const body = b64(enc.encode(JSON.stringify({ ...data, exp: now + SESSION_SECONDS * 1000 })))
  return `${body}.${b64(await crypto.subtle.sign('HMAC', await hmacKey(secret), enc.encode(body)))}`
}

export async function readSession(request, env, now = Date.now()) {
  if (!configured(env)) return null
  const [body, mac] = readCookie(request, SESSION).split('.')
  if (!body || !mac) return null
  try {
    const ok = await crypto.subtle.verify('HMAC', await hmacKey(env.SESSION_KEY), unb64(mac), enc.encode(body))
    if (!ok) return null
    const data = JSON.parse(new TextDecoder().decode(unb64(body)))
    return data.exp > now ? data : null
  } catch {
    return null
  }
}

export const sameOrigin = (request) => request.headers.get('origin') === new URL(request.url).origin

export function redirect(location, cookies = []) {
  const headers = new Headers({ location, 'cache-control': 'no-store' })
  for (const c of cookies) headers.append('set-cookie', c)
  return new Response(null, { status: 302, headers })
}
