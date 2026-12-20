import React, { useMemo, useState } from 'react'
import { Monitor, Cctv, CheckCircle2, AlertCircle } from 'lucide-react'
import { buildRtspPreview } from '../api/client'

const BRANDS = ['Hikvision', 'Dahua', 'CP Plus', 'Axis', 'Generic RTSP']

export default function CameraSetupPage({ cameras, onTestConnection, onSaveCamera }) {
  const [sourceType, setSourceType] = useState('CCTV')
  const [cameraName, setCameraName] = useState('CAM 08')
  const [zone, setZone] = useState('Furnace area')
  const [brand, setBrand] = useState('Hikvision')
  const [ip, setIp] = useState('192.168.1.64')
  const [username, setUsername] = useState('admin')
  const [password, setPassword] = useState('admin123')
  const [channel, setChannel] = useState('1')
  const [quality, setQuality] = useState('sub')
  const [webcamDevice, setWebcamDevice] = useState('0')

  const [testState, setTestState] = useState(null)
  const [saving, setSaving] = useState(false)

  const rtsp = useMemo(
    () => buildRtspPreview({ brand, ip, username, password, channel, quality }),
    [brand, ip, username, password, channel, quality]
  )

  const handleTest = async () => {
    setTestState({ kind: 'info', text: 'Testing stream connection...' })
    const payload =
      sourceType === 'Webcam'
        ? { type: 'Webcam', source: `device ${webcamDevice}`, rtspUrl: `device://${webcamDevice}` }
        : { type: 'CCTV', source: `rtsp://${ip}`, rtspUrl: rtsp.actual }
    const result = await onTestConnection(payload)
    setTestState({
      kind: result.ok ? 'ok' : 'error',
      text: result.message,
    })
  }

  const handleSave = async (e) => {
    e.preventDefault()
    if (!cameraName.trim() || !zone.trim()) return
    setSaving(true)

    const isWebcam = sourceType === 'Webcam'
    const newCam = {
      code: cameraName.trim().toUpperCase(),
      name: zone.trim(),
      shortName: zone.trim(),
      zone: zone.trim(),
      type: isWebcam ? 'Webcam' : 'CCTV',
      brand: isWebcam ? 'Webcam' : brand,
      source: isWebcam ? `device ${webcamDevice}` : `rtsp://${ip}`,
      rtspUrl: isWebcam ? `device://${webcamDevice}` : rtsp.actual,
    }
    const res = await onSaveCamera(newCam)
    setSaving(false)
    setTestState({
      kind: 'ok',
      text: res.message,
    })
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Add a camera</h1>
          <p className="page-subtitle">
            Choose where the video comes from. Use the webcam for testing and CCTV for the factory floor.
          </p>
        </div>
      </div>

      {/* Source type cards */}
      <div className="source-selector-grid">
        <button
          type="button"
          className={`source-card ${sourceType === 'Webcam' ? 'selected' : ''}`}
          onClick={() => {
            setSourceType('Webcam')
            setCameraName('WEBCAM 02')
            setZone('Office test')
            setTestState(null)
          }}
        >
          <div className="source-icon-box">
            <Monitor size={20} />
          </div>
          <div>
            <div style={{ fontSize: 14.5, fontWeight: 700, color: 'var(--text-primary)' }}>
              Webcam
            </div>
            <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 3 }}>
              Laptop or USB camera. Best for quick testing and the POC.
            </div>
            <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--accent-blue)', marginTop: 6 }}>
              No setup needed
            </div>
          </div>
        </button>

        <button
          type="button"
          className={`source-card ${sourceType === 'CCTV' ? 'selected' : ''}`}
          onClick={() => {
            setSourceType('CCTV')
            setCameraName('CAM 08')
            setZone('Furnace area')
            setTestState(null)
          }}
        >
          <div className="source-icon-box">
            <Cctv size={20} />
          </div>
          <div>
            <div style={{ fontSize: 14.5, fontWeight: 700, color: 'var(--text-primary)' }}>
              CCTV camera (RTSP)
            </div>
            <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 3 }}>
              Existing factory cameras or NVR on the same network.
            </div>
            <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--accent-orange)', marginTop: 6 }}>
              Needs IP address, username and password
            </div>
          </div>
        </button>
      </div>

      {/* Form + Connected list */}
      <div className="setup-grid">
        <form className="card" onSubmit={handleSave}>
          <h2 className="card-title" style={{ marginBottom: 16 }}>
            {sourceType === 'CCTV' ? 'CCTV camera details' : 'Webcam details'}
          </h2>

          <div className="form-grid-2">
            <div className="filter-field">
              <label htmlFor="cam-name">Camera name</label>
              <input
                id="cam-name"
                className="input-control"
                value={cameraName}
                onChange={(e) => setCameraName(e.target.value)}
                required
              />
            </div>

            <div className="filter-field">
              <label htmlFor="cam-zone">Zone</label>
              <input
                id="cam-zone"
                className="input-control"
                value={zone}
                onChange={(e) => setZone(e.target.value)}
                required
              />
            </div>

            {sourceType === 'Webcam' ? (
              <div className="filter-field">
                <label htmlFor="webcam-idx">Device index</label>
                <input
                  id="webcam-idx"
                  className="input-control"
                  value={webcamDevice}
                  onChange={(e) => setWebcamDevice(e.target.value)}
                />
              </div>
            ) : (
              <>
                <div className="filter-field">
                  <label htmlFor="cam-brand">Camera brand</label>
                  <select
                    id="cam-brand"
                    className="input-control"
                    value={brand}
                    onChange={(e) => setBrand(e.target.value)}
                  >
                    {BRANDS.map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="filter-field">
                  <label htmlFor="cam-ip">IP address</label>
                  <input
                    id="cam-ip"
                    className="input-control"
                    value={ip}
                    onChange={(e) => setIp(e.target.value)}
                    required
                  />
                </div>

                <div className="filter-field">
                  <label htmlFor="cam-user">Username</label>
                  <input
                    id="cam-user"
                    className="input-control"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                  />
                </div>

                <div className="filter-field">
                  <label htmlFor="cam-pass">Password</label>
                  <input
                    id="cam-pass"
                    type="password"
                    className="input-control"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                </div>

                <div className="filter-field">
                  <label htmlFor="cam-ch">Channel</label>
                  <input
                    id="cam-ch"
                    className="input-control"
                    value={channel}
                    onChange={(e) => setChannel(e.target.value)}
                  />
                </div>

                <div className="filter-field">
                  <label htmlFor="cam-qual">Video quality</label>
                  <select
                    id="cam-qual"
                    className="input-control"
                    value={quality}
                    onChange={(e) => setQuality(e.target.value)}
                  >
                    <option value="sub">Sub stream (faster, recommended)</option>
                    <option value="main">Main stream (higher detail for goggles/gloves)</option>
                  </select>
                </div>
              </>
            )}
          </div>

          {sourceType === 'CCTV' && (
            <div className="rtsp-preview-box">
              <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', fontWeight: 600 }}>
                RTSP address (created automatically)
              </div>
              <div className="rtsp-preview-code">{rtsp.masked}</div>
            </div>
          )}

          {testState && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                marginTop: 14,
                padding: '9px 12px',
                borderRadius: 8,
                fontSize: 12.5,
                fontWeight: 500,
                background:
                  testState.kind === 'ok'
                    ? 'var(--accent-green-soft)'
                    : testState.kind === 'error'
                      ? 'var(--accent-red-soft)'
                      : '#f3f4f6',
                color:
                  testState.kind === 'ok'
                    ? 'var(--accent-green)'
                    : testState.kind === 'error'
                      ? 'var(--accent-red)'
                      : 'var(--text-primary)',
              }}
            >
              {testState.kind === 'ok' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
              <span>{testState.text}</span>
            </div>
          )}

          <div style={{ display: 'flex', gap: 10, marginTop: 16 }}>
            <button type="button" className="btn btn-secondary" onClick={handleTest}>
              Test connection
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving...' : 'Save camera'}
            </button>
          </div>
        </form>

        <section className="card">
          <h2 className="card-title" style={{ marginBottom: 10 }}>
            Connected cameras
          </h2>

          <div>
            {cameras.map((cam) => (
              <div key={cam.id} className="connected-cam-item">
                <div>
                  <div style={{ fontSize: 13.5, fontWeight: 600 }}>
                    {cam.code} · {cam.zone}
                  </div>
                  <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 2 }}>
                    {cam.type} · {cam.type === 'Webcam' ? cam.source : cam.brand}
                  </div>
                </div>
                <span className={`badge ${cam.status === 'Online' ? 'badge-online' : 'badge-offline'}`}>
                  {cam.status}
                </span>
              </div>
            ))}
          </div>

          <div className="tip-box">
            Tip: test the RTSP address in VLC first (Media → Open Network Stream). If the video plays there, it will work here.
          </div>
        </section>
      </div>
    </div>
  )
}
