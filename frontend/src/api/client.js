const DEFAULT_API_BASE = import.meta.env.VITE_API_URL || ''

async function requestJson(baseUrl, path, options = {}) {
  const url = `${baseUrl}${path}`
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 2500)

  try {
    const res = await fetch(url, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {}),
      },
      signal: controller.signal,
    })
    clearTimeout(timer)
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`)
    }
    return await res.json()
  } catch (err) {
    clearTimeout(timer)
    throw err
  }
}

export async function checkBackendHealth(baseUrl = DEFAULT_API_BASE) {
  try {
    const data = await requestJson(baseUrl, '/api/health')
    return { online: true, info: data }
  } catch {
    return { online: false, info: null }
  }
}

export async function fetchDashboardState(baseUrl = DEFAULT_API_BASE) {
  const [cameras, violations] = await Promise.all([
    requestJson(baseUrl, '/api/cameras'),
    requestJson(baseUrl, '/api/violations'),
  ])
  return { cameras, violations }
}

export async function acknowledgeViolationApi(baseUrl, violationId) {
  return requestJson(baseUrl, `/api/violations/${violationId}/acknowledge`, {
    method: 'POST',
  })
}

export async function testCameraConnectionApi(baseUrl, payload) {
  return requestJson(baseUrl, '/api/cameras/test', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export async function createCameraApi(baseUrl, payload) {
  return requestJson(baseUrl, '/api/cameras', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export async function updateSettingsApi(baseUrl, settings) {
  return requestJson(baseUrl, '/api/settings', {
    method: 'PUT',
    body: JSON.stringify(settings),
  })
}

export function buildRtspPreview({ brand, ip, username, password, channel, quality }) {
  const safeUser = username || 'admin'
  const maskedPass = password ? '•'.repeat(Math.min(8, password.length)) : '••••••'
  const rawPass = password || 'admin'
  const safeIp = ip || '192.168.1.64'
  const ch = channel || '1'
  const isSub = quality === 'sub'

  let suffix = `Streaming/Channels/${ch}0${isSub ? '2' : '1'}`
  if (brand === 'Dahua' || brand === 'CP Plus') {
    suffix = `cam/realmonitor?channel=${ch}&subtype=${isSub ? '1' : '0'}`
  } else if (brand === 'Axis') {
    suffix = `axis-media/media.amp?camera=${ch}&resolution=${isSub ? '640x360' : '1280x720'}`
  } else if (brand === 'Generic RTSP') {
    suffix = `stream${ch}${isSub ? '_sub' : '_main'}`
  }

  return {
    masked: `rtsp://${safeUser}:${maskedPass}@${safeIp}:554/${suffix}`,
    actual: `rtsp://${safeUser}:${rawPass}@${safeIp}:554/${suffix}`,
  }
}
