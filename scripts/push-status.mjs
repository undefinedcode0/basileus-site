// usage: node scripts/push-status.mjs
// reads the uptime kuma status page and sends a summary to the site's /api/status
// env: STATUS_URL, STATUS_TOKEN (required), KUMA_URL (default http://127.0.0.1:3001), KUMA_SLUG (default basileus)

const { STATUS_URL, STATUS_TOKEN, KUMA_URL = 'http://127.0.0.1:3001', KUMA_SLUG = 'basileus' } = process.env
const STATUS = { 0: 'down', 1: 'up', 2: 'pending', 3: 'maintenance' }

if (!STATUS_URL || !STATUS_TOKEN) {
  console.error('STATUS_URL and STATUS_TOKEN are required')
  process.exit(1)
}

async function kuma(path) {
  const res = await fetch(KUMA_URL + path, { signal: AbortSignal.timeout(10_000) })
  if (!res.ok) throw new Error(`${path} returned ${res.status}`)
  return res.json()
}

try {
  const [page, beats] = await Promise.all([
    kuma(`/api/status-page/${KUMA_SLUG}`),
    kuma(`/api/status-page/heartbeat/${KUMA_SLUG}`),
  ])

  const monitors = page.publicGroupList
    .flatMap((group) => group.monitorList)
    .map((m) => {
      const last = (beats.heartbeatList[m.id] ?? []).at(-1)
      const uptime = beats.uptimeList[`${m.id}_24`]
      return {
        name: m.name,
        status: STATUS[last?.status] ?? 'pending',
        uptime24: typeof uptime === 'number' ? Math.round(uptime * 10_000) / 100 : null,
        ping: typeof last?.ping === 'number' ? last.ping : null,
      }
    })

  const res = await fetch(STATUS_URL, {
    method: 'PUT',
    headers: { authorization: `Bearer ${STATUS_TOKEN}`, 'content-type': 'application/json' },
    body: JSON.stringify({ monitors }),
    signal: AbortSignal.timeout(15_000),
  })
  if (!res.ok) throw new Error(`push returned ${res.status}`)
} catch (err) {
  console.error(`push-status failed: ${err.message}`)
  process.exit(1)
}
