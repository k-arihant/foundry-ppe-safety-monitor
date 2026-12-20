import React from 'react'
import {
  LayoutGrid,
  Video,
  ListChecks,
  FileText,
  Plus,
  Settings,
  ShieldCheck,
} from 'lucide-react'

const NAV_ITEMS = [
  { id: 'overview', label: 'Overview', icon: LayoutGrid },
  { id: 'cameras', label: 'Live cameras', icon: Video },
  { id: 'violations', label: 'Violation history', icon: ListChecks },
  { id: 'reports', label: 'Reports', icon: FileText },
  { id: 'setup', label: 'Camera setup', icon: Plus },
  { id: 'settings', label: 'Settings', icon: Settings },
]

export default function Sidebar({
  activeTab,
  onSelectTab,
  cameras,
  openViolationsCount,
  backendOnline,
}) {
  const onlineCount = cameras.filter((c) => c.status === 'Online').length
  const totalCount = cameras.length
  const offlineCameras = cameras.filter((c) => c.status !== 'Online')

  return (
    <aside className="sidebar">
      <div>
        <div className="sidebar-brand">
          <div className="brand-icon" aria-hidden="true">
            <ShieldCheck size={19} strokeWidth={2.2} />
          </div>
          <div>
            <div className="brand-title">Foundry Safety</div>
            <div className="brand-sub">PPE Monitor</div>
          </div>
        </div>

        <nav className="sidebar-nav" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon
            const isActive = activeTab === item.id
            return (
              <button
                key={item.id}
                type="button"
                className={`nav-item ${isActive ? 'active' : ''}`}
                onClick={() => onSelectTab(item.id)}
              >
                <Icon size={16} />
                <span>{item.label}</span>
                {item.id === 'violations' && openViolationsCount > 0 && (
                  <span className="nav-badge tabular-nums">{openViolationsCount}</span>
                )}
              </button>
            )
          })}
        </nav>
      </div>

      <div className="sidebar-footer">
        <div className="mode-pill" title={backendOnline ? 'Connected to FastAPI' : 'FastAPI offline — using local preview data'}>
          <span className={`mode-dot ${backendOnline ? 'live' : 'preview'}`} />
          <span>{backendOnline ? 'FastAPI Connected' : 'Preview Mode (Demo Data)'}</span>
        </div>

        <div className="system-status-card">
          <div className="system-status-label">System status</div>
          <div className="system-status-main tabular-nums">
            {onlineCount} of {totalCount} cameras online
          </div>
          {offlineCameras.length > 0 ? (
            <div className="system-status-alert">
              {offlineCameras[0].code} · {offlineCameras[0].zone} offline
            </div>
          ) : (
            <div className="system-status-ok">All camera feeds healthy</div>
          )}
        </div>
      </div>
    </aside>
  )
}
