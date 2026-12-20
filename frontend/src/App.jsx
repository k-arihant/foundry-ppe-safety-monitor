import React, { useEffect, useState } from 'react'
import Sidebar from './components/Sidebar'
import EvidenceModal from './components/EvidenceModal'
import OverviewPage from './pages/OverviewPage'
import LiveCamerasPage from './pages/LiveCamerasPage'
import ViolationHistoryPage from './pages/ViolationHistoryPage'
import CameraSetupPage from './pages/CameraSetupPage'
import ReportsPage from './pages/ReportsPage'
import SettingsPage from './pages/SettingsPage'
import {
  INITIAL_CAMERAS,
  INITIAL_VIOLATIONS,
  HOURLY_BREAKDOWN,
  INITIAL_SETTINGS,
} from './data/previewData'
import {
  checkBackendHealth,
  fetchDashboardState,
  acknowledgeViolationApi,
  testCameraConnectionApi,
  createCameraApi,
  updateSettingsApi,
} from './api/client'

export default function App() {
  const [activeTab, setActiveTab] = useState('overview')
  const [cameras, setCameras] = useState(INITIAL_CAMERAS)
  const [violations, setViolations] = useState(INITIAL_VIOLATIONS)
  const [hourlyBreakdown] = useState(HOURLY_BREAKDOWN)
  const [settings, setSettings] = useState(INITIAL_SETTINGS)
  const [backendOnline, setBackendOnline] = useState(false)
  const [selectedViolation, setSelectedViolation] = useState(null)

  const syncWithBackend = async (baseUrl) => {
    const health = await checkBackendHealth(baseUrl)
    setBackendOnline(health.online)
    if (health.online) {
      try {
        const live = await fetchDashboardState(baseUrl)
        if (Array.isArray(live.cameras)) setCameras(live.cameras)
        if (Array.isArray(live.violations)) setViolations(live.violations)
      } catch {
        // Keep current state if partial endpoint is unavailable
      }
    }
    return health.online
  }

  useEffect(() => {
    syncWithBackend(settings.apiBaseUrl)
  }, [])

  const openViolationsCount = violations.filter((v) => v.status === 'Open').length

  const handleAcknowledge = async (violationId) => {
    setViolations((prev) =>
      prev.map((v) => (v.id === violationId ? { ...v, status: 'Acknowledged' } : v))
    )
    if (backendOnline) {
      try {
        await acknowledgeViolationApi(settings.apiBaseUrl, violationId)
      } catch {
        // Local UI stays responsive
      }
    }
  }

  const handleTestCameraConnection = async (payload) => {
    if (backendOnline) {
      try {
        const res = await testCameraConnectionApi(settings.apiBaseUrl, payload)
        return { ok: Boolean(res.ok), message: res.message || 'Stream reachable via FastAPI.' }
      } catch (err) {
        return { ok: false, message: `FastAPI connection test failed (${err.message}).` }
      }
    }
    return {
      ok: true,
      message: `Preview validation passed for ${payload.source}. Live frame test activates once FastAPI backend is running.`,
    }
  }

  const handleSaveCamera = async (newCam) => {
    const created = {
      id: `cam-${Date.now()}`,
      ...newCam,
      status: 'Online',
      workers: 0,
      violationsToday: 0,
      boxes: [],
    }
    if (backendOnline) {
      try {
        const saved = await createCameraApi(settings.apiBaseUrl, newCam)
        setCameras((prev) => [...prev, saved])
        return { ok: true, message: `Saved ${newCam.code} to FastAPI database.` }
      } catch {
        // Fallback to local state
      }
    }
    setCameras((prev) => [...prev, created])
    return { ok: true, message: `Added ${newCam.code} (${newCam.zone}) to active camera list.` }
  }

  const handleSaveSettings = async (nextSettings) => {
    setSettings(nextSettings)
    if (backendOnline) {
      try {
        await updateSettingsApi(nextSettings.apiBaseUrl, nextSettings)
        return 'Settings saved to FastAPI backend.'
      } catch {
        return 'Settings saved locally (FastAPI endpoint unavailable).'
      }
    }
    return 'Settings saved locally (Preview Mode).'
  }

  const handleExportCsv = () => {
    const header = ['Date', 'Time', 'Camera', 'Zone', 'Worker', 'Missing PPE', 'Confidence', 'Status']
    const rows = violations.map((v) => [
      v.date,
      v.time,
      v.camera,
      v.zone,
      v.worker,
      v.missingPpe,
      `${v.confidence}%`,
      v.status,
    ])
    const csv = [header, ...rows]
      .map((r) => r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\n')

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `foundry_ppe_violations_${new Date().toISOString().slice(0, 10)}.csv`
    link.click()
    URL.revokeObjectURL(url)
  }

  const handlePrintPdf = () => {
    window.print()
  }

  return (
    <div className="app-shell">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        cameras={cameras}
        openViolationsCount={openViolationsCount}
        backendOnline={backendOnline}
      />

      <main className="main-content">
        {activeTab === 'overview' && (
          <OverviewPage
            cameras={cameras}
            violations={violations}
            hourlyBreakdown={hourlyBreakdown}
            backendOnline={backendOnline}
            onAcknowledge={handleAcknowledge}
            onNavigate={setActiveTab}
            onExportCsv={handleExportCsv}
          />
        )}

        {activeTab === 'cameras' && (
          <LiveCamerasPage
            cameras={cameras}
            backendOnline={backendOnline}
            apiBaseUrl={settings.apiBaseUrl}
          />
        )}

        {activeTab === 'violations' && (
          <ViolationHistoryPage
            violations={violations}
            cameras={cameras}
            onSelectEvidence={setSelectedViolation}
            onPrintPdf={handlePrintPdf}
          />
        )}

        {activeTab === 'reports' && (
          <ReportsPage
            cameras={cameras}
            violations={violations}
            onExportCsv={handleExportCsv}
            onPrintPdf={handlePrintPdf}
          />
        )}

        {activeTab === 'setup' && (
          <CameraSetupPage
            cameras={cameras}
            onTestConnection={handleTestCameraConnection}
            onSaveCamera={handleSaveCamera}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsPage
            settings={settings}
            backendOnline={backendOnline}
            onSaveSettings={handleSaveSettings}
            onReconnectBackend={syncWithBackend}
          />
        )}
      </main>

      <EvidenceModal
        violation={selectedViolation}
        onClose={() => setSelectedViolation(null)}
        onAcknowledge={handleAcknowledge}
      />
    </div>
  )
}
