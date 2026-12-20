import React from 'react'
import { X, CheckCircle2 } from 'lucide-react'

export default function EvidenceModal({ violation, onClose, onAcknowledge }) {
  if (!violation) return null

  return (
    <div className="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h3 className="card-title" style={{ fontSize: 16 }}>
              {violation.alertTitle}
            </h3>
            <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 2 }}>
              {violation.worker} · {violation.camera} · {violation.zone}
            </div>
          </div>
          <button type="button" className="btn btn-icon" onClick={onClose} aria-label="Close modal">
            <X size={17} />
          </button>
        </div>

        <div className="modal-body">
          <div className="evidence-stage">
            {violation.photoUrl ? (
              <img
                src={violation.photoUrl}
                alt={`Evidence for ${violation.alertTitle}`}
                style={{ width: '100%', height: '100%', objectFit: 'contain' }}
              />
            ) : (
              <>
                <div
                  className="det-box missing"
                  style={{ left: '41%', top: '18%', width: '18%', height: '66%' }}
                >
                  <span className="det-tag missing">
                    {violation.missingPpe} · {violation.confidence}%
                  </span>
                </div>
                <span
                  style={{
                    position: 'absolute',
                    left: 12,
                    bottom: 10,
                    fontSize: 11.5,
                    color: '#d1d5db',
                    fontWeight: 600,
                  }}
                >
                  {violation.camera} · {violation.zone} · {violation.time}
                </span>
                <span
                  style={{
                    position: 'absolute',
                    right: 12,
                    top: 10,
                    fontSize: 11,
                    color: '#9ca3af',
                  }}
                >
                  Snapshot preview (awaiting FastAPI evidence storage)
                </span>
              </>
            )}
          </div>

          <div className="evidence-meta-grid">
            <div className="meta-pill">
              <div className="meta-pill-label">Missing PPE</div>
              <div className="meta-pill-val" style={{ color: 'var(--accent-orange)' }}>
                {violation.missingPpe}
              </div>
            </div>
            <div className="meta-pill">
              <div className="meta-pill-label">Detection confidence</div>
              <div className="meta-pill-val tabular-nums">{violation.confidence}%</div>
            </div>
            <div className="meta-pill">
              <div className="meta-pill-label">Review status</div>
              <div
                className="meta-pill-val"
                style={{
                  color: violation.status === 'Open' ? 'var(--accent-orange)' : 'var(--accent-blue)',
                }}
              >
                {violation.status}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 18 }}>
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Close
            </button>
            {violation.status === 'Open' && (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  onAcknowledge(violation.id)
                  onClose()
                }}
              >
                <CheckCircle2 size={15} />
                Acknowledge violation
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
