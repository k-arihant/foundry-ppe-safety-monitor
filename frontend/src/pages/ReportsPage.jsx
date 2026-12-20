import React from 'react'
import { Download, Printer } from 'lucide-react'
import { PPE_ITEMS } from '../data/previewData'

export default function ReportsPage({ cameras, violations, onExportCsv, onPrintPdf }) {
  const openCount = violations.filter((v) => v.status === 'Open').length
  const ackCount = violations.filter((v) => v.status === 'Acknowledged').length

  const zoneSummary = cameras.map((cam) => {
    const camViolations = violations.filter((v) => v.camera === cam.code)
    return {
      code: cam.code,
      zone: cam.zone,
      status: cam.status,
      workers: cam.workers,
      violations: camViolations.length,
    }
  })

  const itemSummary = PPE_ITEMS.map((item) => ({
    item: item.label,
    total: violations.filter((v) => v.itemKey === item.key).length,
    open: violations.filter((v) => v.itemKey === item.key && v.status === 'Open').length,
  }))

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Safety reports</h1>
          <p className="page-subtitle">Shift compliance summary, item breakdown, and exportable audit logs</p>
        </div>

        <div className="header-actions">
          <button type="button" className="btn btn-secondary" onClick={onPrintPdf}>
            <Printer size={15} />
            Print / PDF
          </button>
          <button type="button" className="btn btn-primary" onClick={onExportCsv}>
            <Download size={15} />
            Export CSV
          </button>
        </div>
      </div>

      <div className="kpi-grid" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
        <div className="kpi-card">
          <div className="kpi-label">Total recorded violations</div>
          <div className="kpi-value tabular-nums">{violations.length}</div>
          <div className="kpi-note">Across {cameras.length} configured cameras</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Open alerts</div>
          <div className="kpi-value orange tabular-nums">{openCount}</div>
          <div className="kpi-note">Pending supervisor acknowledgement</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Acknowledged</div>
          <div className="kpi-value tabular-nums" style={{ color: 'var(--accent-blue)' }}>
            {ackCount}
          </div>
          <div className="kpi-note">Verified and logged</div>
        </div>
      </div>

      <div className="overview-grid">
        <section className="card">
          <div className="card-header">
            <h2 className="card-title">Bay & camera summary</h2>
          </div>
          <table className="data-table">
            <thead>
              <tr>
                <th>Camera</th>
                <th>Zone</th>
                <th>Status</th>
                <th>Workers</th>
                <th>Violations</th>
              </tr>
            </thead>
            <tbody>
              {zoneSummary.map((row) => (
                <tr key={row.code}>
                  <td style={{ fontWeight: 600 }}>{row.code}</td>
                  <td>{row.zone}</td>
                  <td>
                    <span className={`badge ${row.status === 'Online' ? 'badge-online' : 'badge-offline'}`}>
                      {row.status}
                    </span>
                  </td>
                  <td className="tabular-nums">{row.workers}</td>
                  <td className="tabular-nums" style={{ fontWeight: 600 }}>{row.violations}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section className="card">
          <div className="card-header">
            <h2 className="card-title">PPE item breakdown</h2>
          </div>
          <table className="data-table">
            <thead>
              <tr>
                <th>PPE item</th>
                <th>Total</th>
                <th>Open</th>
              </tr>
            </thead>
            <tbody>
              {itemSummary.map((row) => (
                <tr key={row.item}>
                  <td style={{ fontWeight: 500 }}>{row.item}</td>
                  <td className="tabular-nums" style={{ fontWeight: 600 }}>{row.total}</td>
                  <td className="tabular-nums" style={{ color: row.open > 0 ? 'var(--accent-orange)' : 'var(--text-secondary)' }}>
                    {row.open}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>
    </div>
  )
}
