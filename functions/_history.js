export const BUCKET_MS = 5 * 60_000
export const BUCKETS = 288
const RANK = { up: 0, maintenance: 1, pending: 2, down: 3 }

export function cleanHistory(raw, now) {
  if (!Array.isArray(raw)) return []
  const newest = Math.floor(now / BUCKET_MS)
  const oldest = newest - BUCKETS + 1
  const out = []
  let prev = -Infinity
  for (const e of raw) {
    if (!Array.isArray(e) || e.length !== 4) continue
    const [t, s, p, n] = e
    if (!Number.isInteger(t) || t < oldest || t > newest || t <= prev) continue
    if (!Number.isInteger(s) || s < 0 || s > 3) continue
    if (p !== null && !(typeof p === 'number' && Number.isFinite(p) && p >= 0)) continue
    if (!Number.isInteger(n) || n < 0 || n > 1000) continue
    out.push([t, s, p, n])
    prev = t
  }
  return out
}

export function addSample(history, sample, now) {
  const out = cleanHistory(history, now)
  const t = Math.floor(now / BUCKET_MS)
  const s = RANK[sample.status]
  const ping = typeof sample.ping === 'number' ? Math.round(sample.ping) : null
  const last = out.at(-1)
  if (last && last[0] === t) {
    last[1] = Math.max(last[1], s)
    if (ping !== null) {
      if (last[2] === null) {
        last[2] = ping
        last[3] = 1
      } else {
        last[2] = Math.round((last[2] * last[3] + ping) / (last[3] + 1))
        last[3] += 1
      }
    }
  } else {
    out.push([t, s, ping, ping === null ? 0 : 1])
  }
  return out
}
