import React, { useEffect, useState } from 'react'
import { VideoOff } from 'lucide-react'

export default function LiveCamerasPage({ cameras, backendOnline, apiBaseUrl }) {
  const [clock, setClock] = useState(() => new Date().toLocaleTimeString('en-GB', { hour12: false }))

  useEffect(() => {
    const timer = setInterval(() => {
      setClock(new Date().toLocaleTimeString('en-GB', { hour12: false }))
    }, 1000)
    return () => clearInterval(timer)
  }, [])

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Live cameras</h1>
          <p className="page-subtitle">Webcam and CCTV feeds with safety gear detection</p>
        </div>

        <div className="legend-row">
          <div className="legend-item">
            <span className="legend-box ok" />
            <span>All PPE worn</span>
          </div>
          <div className="legend-item">
            <span className="legend-box missing" />
            <span>PPE missing</span>
          </div>
        </div>
      </div>

      <div className="cameras-grid">
        {cameras.map((cam) => {
          const isOnline = cam.status === 'Online'
          return (
            <article key={cam.id} className="camera-card">
              <div className="camera-card-top">
                <div>
                  <h2 className="camera-card-title">{cam.name}</h2>
                  <div className="camera-card-sub">
                    {cam.code} · {cam.type} · {cam.source}
                  </div>
                </div>
                <span className={`badge ${isOnline ? 'badge-online' : 'badge-offline'}`}>
                  {cam.status}
                </span>
              </div>

              <div className="camera-viewport">
                {isOnline ? (
                  <>
                    <div className="camera-live-pill tabular-nums">
                      <span className="live-dot-red" />
                      <span>LIVE · {clock}</span>
                    </div>

                    {backendOnline ? (
                      <img
                        src={`${apiBaseUrl}/api/cameras/${cam.id}/stream`}
                        alt={`Live stream ${cam.name}`}
                        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                      />
                    ) : (
                      (cam.boxes || []).map((box) => (
                        <div
                          key={box.id}
                          className={`det-box ${box.status === 'ok' ? 'ok' : 'missing'}`}
                          style={{
                            left: `${box.x}%`,
                            top: `${box.y}%`,
                            width: `${box.w}%`,
                            height: `${box.h}%`,
                          }}
                        >
                          <span className={`det-tag ${box.status === 'ok' ? 'ok' : 'missing'}`}>
                            {box.label}
                          </span>
                        </div>
                      ))
                    )}
                  </>
                ) : (
                  <div className="camera-offline-center">
                    <VideoOff size={24} />
                    <span>No signal since {cam.offlineSince || '09:12'}</span>
                  </div>
                )}
              </div>

              <div className="camera-card-footer tabular-nums">
                <span>
                  Workers: <strong>{cam.workers}</strong>
                </span>
                <span>
                  Violations today: <strong>{cam.violationsToday}</strong>
                </span>
              </div>
            </article>
          )
        })}
      </div>
    </div>
  )
}
