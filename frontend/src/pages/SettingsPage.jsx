import React, { useState } from 'react'
import { Save, RefreshCw } from 'lucide-react'
import { PPE_ITEMS } from '../data/previewData'

export default function SettingsPage({
  settings,
  backendOnline,
  onSaveSettings,
  onReconnectBackend,
}) {
  const [draft, setDraft] = useState(settings)
  const [savedMsg, setSavedMsg] = useState('')

  const toggleRule = (zone, itemKey) => {
    setDraft((prev) => ({
      ...prev,
      zoneRules: {
        ...prev.zoneRules,
        [zone]: {
          ...prev.zoneRules[zone],
          [itemKey]: !prev.zoneRules[zone][itemKey],
        },
      },
    }))
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    const msg = await onSaveSettings(draft)
    setSavedMsg(msg)
    setTimeout(() => setSavedMsg(''), 3500)
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Settings</h1>
          <p className="page-subtitle">
            Configure FastAPI backend connection, violation rule timing, and zone-specific PPE requirements
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
        <section className="card">
          <div className="card-header">
            <h2 className="card-title">Detection & backend connection</h2>
            <span className={`badge ${backendOnline ? 'badge-online' : 'badge-offline'}`}>
              {backendOnline ? 'FastAPI Online' : 'FastAPI Offline (Demo Fallback)'}
            </span>
          </div>

          <div className="form-grid-2">
            <div className="filter-field">
              <label htmlFor="api-url">FastAPI backend URL</label>
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  id="api-url"
                  className="input-control"
                  style={{ flex: 1 }}
                  value={draft.apiBaseUrl}
                  onChange={(e) => setDraft({ ...draft, apiBaseUrl: e.target.value })}
                />
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => onReconnectBackend(draft.apiBaseUrl)}
                >
                  <RefreshCw size={14} />
                  Check
                </button>
              </div>
            </div>

            <div className="filter-field">
              <label htmlFor="conf-thresh">Detection confidence threshold</label>
              <input
                id="conf-thresh"
                type="number"
                step="0.05"
                min="0.1"
                max="0.95"
                className="input-control"
                value={draft.confidenceThreshold}
                onChange={(e) => setDraft({ ...draft, confidenceThreshold: Number(e.target.value) })}
              />
            </div>

            <div className="filter-field">
              <label htmlFor="confirm-sec">Missing PPE persistence (seconds before alert)</label>
              <input
                id="confirm-sec"
                type="number"
                min="1"
                max="30"
                className="input-control"
                value={draft.confirmSeconds}
                onChange={(e) => setDraft({ ...draft, confirmSeconds: Number(e.target.value) })}
              />
            </div>

            <div className="filter-field">
              <label htmlFor="cooldown-min">Alert cooldown per worker & item (minutes)</label>
              <input
                id="cooldown-min"
                type="number"
                min="1"
                max="60"
                className="input-control"
                value={draft.cooldownMinutes}
                onChange={(e) => setDraft({ ...draft, cooldownMinutes: Number(e.target.value) })}
              />
            </div>
          </div>
        </section>

        <section className="card">
          <div className="card-header">
            <h2 className="card-title">Required PPE by foundry zone</h2>
            <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
              Rule engine checks only the gear enabled for each bay
            </span>
          </div>

          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Zone</th>
                  {PPE_ITEMS.map((item) => (
                    <th key={item.key}>{item.label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {Object.entries(draft.zoneRules).map(([zone, rules]) => (
                  <tr key={zone}>
                    <td style={{ fontWeight: 600 }}>{zone}</td>
                    {PPE_ITEMS.map((item) => (
                      <td key={item.key}>
                        <input
                          type="checkbox"
                          checked={Boolean(rules[item.key])}
                          onChange={() => toggleRule(zone, item.key)}
                          aria-label={`${zone} requires ${item.label}`}
                          style={{ width: 16, height: 16, accentColor: 'var(--accent-orange)', cursor: 'pointer' }}
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 18 }}>
            <span style={{ fontSize: 12.5, color: 'var(--accent-green)', fontWeight: 600 }}>
              {savedMsg}
            </span>
            <button type="submit" className="btn btn-primary">
              <Save size={15} />
              Save settings
            </button>
          </div>
        </section>
      </form>
    </div>
  )
}
