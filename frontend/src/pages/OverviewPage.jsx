import React from 'react'
import { Bell, Download } from 'lucide-react'
import { PPE_ITEMS } from '../data/previewData'

export default function OverviewPage({
  cameras,
  violations,
  hourlyBreakdown,
  backendOnline,
  onAcknowledge,
  onNavigate,
  onExportCsv,
}) {
  const onlineCount = cameras.filter((c) => c.status === 'Online').length
  const totalCameras = cameras.length
  const cctvOnline = cameras.filter((c) => c.type === 'CCTV' && c.status === 'Online').length
  const webcamOnline = cameras.filter((c) => c.type === 'Webcam' && c.status === 'Online').length
  const totalWorkers = cameras.reduce((acc, c) => acc + (c.workers || 0), 0)

  const openViolations = violations.filter((v) => v.status === 'Open')
  const compliancePct =
    totalWorkers > 0
      ? Math.max(50, Math.min(100, Math.round(100 - (openViolations.length / Math.max(totalWorkers, 1)) * 45)))
      : 92

  const liveAlerts = violations.slice(0, 5)

  // Violations by PPE item
  const ppeCounts = PPE_ITEMS.map((item) => {
    const count = violations.filter((v) => v.itemKey === item.key).length
    return { ...item, count }
  }).sort((a, b) => b.count - a.count)
  const maxPpeCount = Math.max(1, ...ppeCounts.map((p) => p.count))

  // Hourly chart
  const maxHourCount = Math.max(1, ...hourlyBreakdown.map((h) => h.count))
  const peakHour = hourlyBreakdown.reduce(
    (best, cur) => (cur.count > best.count ? cur : best),
    hourlyBreakdown[0] || { hour: '10:00', count: 0 }
  )

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Safety overview</h1>
          <p className="page-subtitle">Today · Shift A (06:00–14:00) · All bays</p>
        </div>

        <div className="header-actions">
          <div className="status-chip">
            <span className={`status-chip-dot ${backendOnline ? 'live' : ''}`} />
            <span>{backendOnline ? 'Monitoring live' : 'Preview monitoring'}</span>
          </div>
          <button
            type="button"
            className="btn btn-icon"
            title="View open alerts"
            onClick={() => onNavigate('violations')}
          >
            <Bell size={16} />
          </button>
          <button type="button" className="btn btn-primary" onClick={onExportCsv}>
            <Download size={15} />
            Export report
          </button>
        </div>
      </div>

      {/* 4 KPI Cards */}
      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label">PPE compliance</div>
          <div className="kpi-value tabular-nums">{compliancePct}%</div>
          <div className="kpi-note positive">Up 3% from yesterday</div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">Violations today</div>
          <div className="kpi-value orange tabular-nums">{violations.length}</div>
          <div className="kpi-note tabular-nums">{openViolations.length} not yet acknowledged</div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">Workers on camera</div>
          <div className="kpi-value tabular-nums">{totalWorkers}</div>
          <div className="kpi-note">
            Across {cctvOnline} CCTV cameras + {webcamOnline} webcam
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">Cameras online</div>
          <div className="kpi-value tabular-nums">
            {onlineCount}/{totalCameras}
          </div>
          <div className={`kpi-note ${totalCameras - onlineCount > 0 ? 'warn' : 'positive'}`}>
            {totalCameras - onlineCount > 0
              ? `${totalCameras - onlineCount} camera needs attention`
              : 'All cameras operational'}
          </div>
        </div>
      </div>

      {/* Middle 2-column grid */}
      <div className="overview-grid">
        {/* Live Alerts */}
        <section className="card">
          <div className="card-header">
            <h2 className="card-title">Live alerts</h2>
            <button type="button" className="card-link" onClick={() => onNavigate('violations')}>
              View all violations
            </button>
          </div>

          <div className="alert-list">
            {liveAlerts.map((v) => (
              <div key={v.id} className="alert-row">
                <div className="alert-thumb">
                  {v.photoUrl ? (
                    <img src={v.photoUrl} alt={v.alertTitle} />
                  ) : (
                    <div className="thumb-box" />
                  )}
                  <span className="thumb-cam-tag">{v.camera}</span>
                </div>

                <div className="alert-info">
                  <div className="alert-title">{v.alertTitle}</div>
                  <div className="alert-meta">
                    {v.worker} · {v.camera} · {v.zone}
                  </div>
                </div>

                <div className="alert-right">
                  <span className="alert-time tabular-nums">{v.shortTime}</span>
                  {v.status === 'Open' ? (
                    <button
                      type="button"
                      className="btn btn-orange-outline"
                      onClick={() => onAcknowledge(v.id)}
                    >
                      Acknowledge
                    </button>
                  ) : (
                    <span className="badge-ack">Acknowledged</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Right Stack */}
        <div className="overview-right-stack">
          <section className="card">
            <div className="card-header">
              <h2 className="card-title">Violations by PPE item</h2>
            </div>

            <div className="ppe-bars">
              {ppeCounts.map((item) => (
                <div key={item.key}>
                  <div className="ppe-bar-header">
                    <span>{item.label}</span>
                    <strong className="tabular-nums">{item.count}</strong>
                  </div>
                  <div className="ppe-bar-track">
                    <div
                      className="ppe-bar-fill"
                      style={{ width: `${Math.round((item.count / maxPpeCount) * 100)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="card">
            <div className="card-header">
              <h2 className="card-title">Cameras</h2>
              <button type="button" className="card-link" onClick={() => onNavigate('cameras')}>
                Open live view
              </button>
            </div>

            <div className="camera-mini-list">
              {cameras.map((cam) => (
                <div key={cam.id} className="camera-mini-row">
                  <div className="camera-mini-name">
                    <strong>{cam.code}</strong> <span>· {cam.shortName}</span>
                  </div>
                  <span className={`badge ${cam.status === 'Online' ? 'badge-online' : 'badge-offline'}`}>
                    {cam.status}
                  </span>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>

      {/* Bottom Hourly Chart */}
      <section className="card">
        <div className="card-header" style={{ marginBottom: 4 }}>
          <h2 className="card-title">Violations by hour</h2>
          <span style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
            Peak at {peakHour.hour}–{String(Number(peakHour.hour.slice(0, 2)) + 1).padStart(2, '0')}:00 near the pouring bay
          </span>
        </div>

        <div className="hourly-chart">
          {hourlyBreakdown.map((slot) => {
            const pct = slot.count === 0 ? 4 : Math.max(14, Math.round((slot.count / maxHourCount) * 100))
            const isPeak = slot.hour === peakHour.hour && slot.count > 0
            return (
              <div key={slot.hour} className="hour-col">
                <span className="hour-count tabular-nums">{slot.count}</span>
                <div
                  className={`hour-bar ${isPeak ? 'peak' : ''}`}
                  style={{ height: `${pct}%` }}
                  title={`${slot.hour}: ${slot.count} violations`}
                />
                <span className="hour-label tabular-nums">{slot.hour}</span>
              </div>
            )
          })}
        </div>
      </section>
    </div>
  )
}
