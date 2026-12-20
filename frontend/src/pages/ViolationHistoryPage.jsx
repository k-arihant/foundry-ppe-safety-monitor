import React, { useMemo, useState } from 'react'
import { Download } from 'lucide-react'
import { PPE_ITEMS } from '../data/previewData'

export default function ViolationHistoryPage({
  violations,
  cameras,
  onSelectEvidence,
  onPrintPdf,
}) {
  const [dateFilter, setDateFilter] = useState('')
  const [cameraFilter, setCameraFilter] = useState('ALL')
  const [ppeFilter, setPpeFilter] = useState('ALL')

  const filtered = useMemo(() => {
    return violations.filter((v) => {
      if (dateFilter && v.date !== dateFilter) return false
      if (cameraFilter !== 'ALL' && v.camera !== cameraFilter) return false
      if (ppeFilter !== 'ALL' && v.itemKey !== ppeFilter) return false
      return true
    })
  }, [violations, dateFilter, cameraFilter, ppeFilter])

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Violation history</h1>
          <p className="page-subtitle">
            Every case of missing safety gear, with photo, time and camera name
          </p>
        </div>

        <div className="header-actions">
          <button type="button" className="btn btn-primary" onClick={onPrintPdf}>
            <Download size={15} />
            Download PDF report
          </button>
        </div>
      </div>

      <section className="card">
        <div className="filter-bar">
          <div className="filter-field">
            <label htmlFor="filter-date">Date</label>
            <input
              id="filter-date"
              type="date"
              className="input-control"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
            />
          </div>

          <div className="filter-field">
            <label htmlFor="filter-camera">Camera</label>
            <select
              id="filter-camera"
              className="input-control"
              value={cameraFilter}
              onChange={(e) => setCameraFilter(e.target.value)}
            >
              <option value="ALL">All cameras</option>
              {cameras.map((cam) => (
                <option key={cam.id} value={cam.code}>
                  {cam.code} · {cam.zone}
                </option>
              ))}
            </select>
          </div>

          <div className="filter-field">
            <label htmlFor="filter-ppe">Missing PPE</label>
            <select
              id="filter-ppe"
              className="input-control"
              value={ppeFilter}
              onChange={(e) => setPpeFilter(e.target.value)}
            >
              <option value="ALL">All items</option>
              {PPE_ITEMS.map((item) => (
                <option key={item.key} value={item.key}>
                  {item.missingLabel}
                </option>
              ))}
            </select>
          </div>

          {(dateFilter || cameraFilter !== 'ALL' || ppeFilter !== 'ALL') && (
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                setDateFilter('')
                setCameraFilter('ALL')
                setPpeFilter('ALL')
              }}
            >
              Reset
            </button>
          )}

          <div
            style={{
              marginLeft: 'auto',
              fontSize: 12.5,
              color: 'var(--text-secondary)',
              paddingBottom: 6,
            }}
            className="tabular-nums"
          >
            Showing <strong>{filtered.length}</strong> of {violations.length}
          </div>
        </div>

        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Photo</th>
                <th>Time</th>
                <th>Camera</th>
                <th>Zone</th>
                <th>Missing PPE</th>
                <th>Confidence</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} style={{ textAlign: 'center', color: 'var(--text-secondary)', padding: 28 }}>
                    No violations match the selected filters.
                  </td>
                </tr>
              ) : (
                filtered.map((v) => (
                  <tr key={v.id}>
                    <td>
                      <div className="table-thumb">
                        {v.photoUrl ? (
                          <img src={v.photoUrl} alt={v.missingPpe} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                        ) : (
                          <div className="thumb-box" style={{ width: 18, height: 26 }} />
                        )}
                      </div>
                    </td>
                    <td className="tabular-nums" style={{ fontWeight: 500 }}>{v.time}</td>
                    <td style={{ fontWeight: 600 }}>{v.camera}</td>
                    <td>{v.zone}</td>
                    <td>
                      <span className="badge badge-ppe-missing">{v.missingPpe}</span>
                    </td>
                    <td className="tabular-nums">{v.confidence}%</td>
                    <td>
                      <span className={v.status === 'Open' ? 'badge-open' : 'badge-ack'}>
                        {v.status}
                      </span>
                    </td>
                    <td>
                      <button
                        type="button"
                        className="card-link"
                        onClick={() => onSelectEvidence(v)}
                      >
                        View evidence
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
