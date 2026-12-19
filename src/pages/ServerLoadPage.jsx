import React, { useCallback, useEffect, useState } from "react"
import { Activity, Pause, Play, RefreshCw, Server, Trash2, Zap } from "lucide-react"
import adminApi from "../api/adminApi"
import { useAdminAuth } from "../context/AdminAuthContext"
import ManualModeNotice from "../components/ManualModeNotice"

const formatUptime = (sec) => {
  const s = Math.max(0, Number(sec) || 0)
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const rem = s % 60
  if (h > 0) return `${h}h ${m}m`
  if (m > 0) return `${m}m ${rem}s`
  return `${rem}s`
}

export default function ServerLoadPage() {
  const { manualMode } = useAdminAuth()
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(false)
  const [switching, setSwitching] = useState(false)
  const [clearing, setClearing] = useState(false)
  const [paused, setPaused] = useState(true)
  const [durationMins, setDurationMins] = useState("60")
  const [error, setError] = useState("")
  const [msg, setMsg] = useState("")

  const load = useCallback(async () => {
    setLoading(true)
    setError("")
    try {
      const res = await adminApi.get("/ops/server-load")
      setData(res.data?.data || null)
    } catch (err) {
      setError(err?.response?.data?.message || "Failed to load server load metrics")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!manualMode) {
      load()
    }
  }, [load, manualMode])

  useEffect(() => {
    const onRefresh = () => load()
    window.addEventListener("admin:refresh", onRefresh)
    return () => window.removeEventListener("admin:refresh", onRefresh)
  }, [load])

  useEffect(() => {
    if (paused || manualMode || !data?.trackingEnabled) return
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") load()
    }, 10000)
    return () => clearInterval(timer)
  }, [paused, manualMode, data?.trackingEnabled, load])

  const handleToggleTracking = async (enable) => {
    setSwitching(true)
    setError("")
    setMsg("")
    try {
      const mins = enable ? Number(durationMins || 0) : 0
      await adminApi.post("/ops/switches", {
        serverLoadEnabled: Boolean(enable),
        serverLoadDurationMinutes: mins > 0 ? mins : 0,
        reason: enable ? `Enable server load tracking (${mins > 0 ? `${mins}m` : "manual"})` : "Cool down server load tracking"
      })
      setMsg(
        enable
          ? `Server Load Tracking enabled${mins > 0 ? ` for ${mins} minutes` : " (manual until cooled down)"}.`
          : "Server Load Tracking switched to Cool Mode (Off) — zero Redis/CPU tracking overhead."
      )
      await load()
    } catch (err) {
      setError(err?.response?.data?.message || "Failed to toggle server load tracking")
    } finally {
      setSwitching(false)
    }
  }

  const handleClear = async () => {
    if (!window.confirm("Clear all accumulated server load counters?")) return
    setClearing(true)
    setError("")
    setMsg("")
    try {
      await adminApi.post("/ops/server-load/clear", { reason: "Clear server load counters from admin UI" })
      setMsg("Server load counters cleared.")
      await load()
    } catch (err) {
      setError(err?.response?.data?.message || "Failed to clear counters")
    } finally {
      setClearing(false)
    }
  }

  const trackingEnabled = Boolean(data?.trackingEnabled)
  const trackingUntil = data?.trackingUntil ? new Date(data.trackingUntil).toLocaleTimeString() : null
  const summary = data?.summary || {}
  const servers = data?.servers || []

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800, display: "flex", alignItems: "center", gap: 8 }}>
            <Server size={21} style={{ color: "var(--eh-orange)" }} />
            Server Load &amp; Routing Monitor
          </h1>
          <div style={{ fontSize: 12.5, color: "var(--eh-ink-muted)", marginTop: 2 }}>
            See which Render server is handling traffic and compare live request load. Stays in Cool Mode (Off) until you enable it.
          </div>
        </div>

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          {data?.respondedByServer && (
            <span className="eh-badge eh-badge-orange mono">
              Current Response: {data.respondedByServer}
            </span>
          )}
          <button
            type="button"
            className="eh-btn eh-btn-secondary eh-btn-sm"
            onClick={() => setPaused((p) => !p)}
            disabled={manualMode || !trackingEnabled}
          >
            {paused ? <Play size={14} /> : <Pause size={14} />}
            {paused ? "Auto-Poll Off (10s)" : "Live Poll Active"}
          </button>
          <button type="button" className="eh-btn eh-btn-primary eh-btn-sm" onClick={load} disabled={loading}>
            <RefreshCw size={14} /> Refresh
          </button>
        </div>
      </div>

      {/* Cool / Active Toggle Banner */}
      <div
        className="eh-card"
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 12,
          borderColor: trackingEnabled ? "var(--eh-orange)" : "var(--eh-border)"
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <span className={`eh-badge ${trackingEnabled ? "eh-badge-success" : "eh-badge-muted"}`}>
            {trackingEnabled ? "Tracking Active" : "Cool Mode (Off)"}
          </span>
          <span style={{ fontSize: 12.5, color: "var(--eh-ink-muted)" }}>
            {trackingEnabled
              ? `Recording per-server load in Redis${trackingUntil ? ` until ${trackingUntil}` : " (manual until cooled down)"}. Propagates across servers in ~10s.`
              : "Idle with zero per-request tracking overhead. Click Enable when you want to watch load split across Render servers."}
          </span>
        </div>

        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          {!trackingEnabled ? (
            <>
              <select
                className="eh-select"
                style={{ width: 130 }}
                value={durationMins}
                onChange={(e) => setDurationMins(e.target.value)}
              >
                <option value="30">For 30 min</option>
                <option value="60">For 1 hour</option>
                <option value="240">For 4 hours</option>
                <option value="0">Until cooled</option>
              </select>
              <button
                type="button"
                className="eh-btn eh-btn-primary eh-btn-sm"
                disabled={switching}
                onClick={() => handleToggleTracking(true)}
              >
                <Zap size={14} /> {switching ? "Enabling..." : "Enable Load Tracking"}
              </button>
            </>
          ) : (
            <button
              type="button"
              className="eh-btn eh-btn-secondary eh-btn-sm"
              disabled={switching}
              onClick={() => handleToggleTracking(false)}
            >
              <Pause size={14} /> {switching ? "Updating..." : "Cool Down (Turn Off)"}
            </button>
          )}

          <button
            type="button"
            className="eh-btn eh-btn-danger eh-btn-sm"
            disabled={clearing}
            onClick={handleClear}
          >
            <Trash2 size={14} /> Clear Stats
          </button>
        </div>
      </div>

      {error && <div className="eh-alert eh-alert-danger">{error}</div>}
      {msg && <div className="eh-alert eh-alert-success">{msg}</div>}

      {loading && !data ? (
        <div className="eh-card">Loading server load telemetry...</div>
      ) : !data ? (
        <ManualModeNotice onFetch={load} loading={loading} />
      ) : (
        <>
          <div className="eh-grid eh-grid-4">
            <div className="eh-kpi">
              <div className="eh-kpi-label">Detected Servers</div>
              <div className="eh-kpi-value">{summary.serverCount || 0}</div>
              <div className="eh-kpi-sub">Reporting via shared Redis</div>
            </div>
            <div className="eh-kpi">
              <div className="eh-kpi-label">Tracked Requests</div>
              <div className="eh-kpi-value">{(summary.totalRequests || 0).toLocaleString()}</div>
              <div className="eh-kpi-sub">{trackingEnabled ? "Live counter active" : "Cool Mode paused"}</div>
            </div>
            <div className="eh-kpi">
              <div className="eh-kpi-label">Traffic Rate (1m)</div>
              <div className="eh-kpi-value">{summary.totalRpm1m || 0}</div>
              <div className="eh-kpi-sub">requests in current minute</div>
            </div>
            <div className="eh-kpi">
              <div className="eh-kpi-label">Tracked Errors</div>
              <div className="eh-kpi-value" style={{ color: (summary.totalErrors || 0) > 0 ? "var(--eh-danger)" : "var(--eh-ink)" }}>
                {summary.totalErrors || 0}
              </div>
              <div className="eh-kpi-sub">4xx + 5xx across servers</div>
            </div>
          </div>

          {servers.length > 0 && (
            <div className="eh-card" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <div className="eh-card-header" style={{ marginBottom: 0 }}>
                <h2 className="eh-card-title" style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <Activity size={16} style={{ color: "var(--eh-orange)" }} />
                  Load Distribution Across Servers
                </h2>
                <span style={{ fontSize: 12, color: "var(--eh-ink-muted)" }}>
                  Updated {data.dataAsOf ? new Date(data.dataAsOf).toLocaleTimeString() : "just now"}
                </span>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 14 }}>
                {servers.map((srv) => (
                  <div
                    key={srv.serverName}
                    style={{
                      padding: 16,
                      borderRadius: 14,
                      border: `1px solid ${srv.isCurrentResponder ? "var(--eh-orange)" : "var(--eh-border)"}`,
                      background: "var(--eh-bg-subtle)",
                      display: "flex",
                      flexDirection: "column",
                      gap: 10
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <div style={{ fontWeight: 800, fontSize: 15 }} className="mono">
                        {srv.serverName}
                      </div>
                      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                        {srv.isCurrentResponder && (
                          <span className="eh-badge eh-badge-orange">Served This Check</span>
                        )}
                        <span className="eh-badge eh-badge-success">{srv.loadPercent}% share</span>
                      </div>
                    </div>

                    <div style={{ height: 10, background: "#E5E7EB", borderRadius: 999, overflow: "hidden" }}>
                      <div
                        style={{
                          width: `${Math.min(100, Math.max(0, srv.loadPercent))}%`,
                          height: "100%",
                          background: "linear-gradient(90deg, #FF7A1A, #EA580C)"
                        }}
                      />
                    </div>

                    <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 8, fontSize: 12.5 }}>
                      <div>Requests: <strong className="mono">{srv.requests.toLocaleString()}</strong></div>
                      <div>RPM (1m / 5m): <strong className="mono">{srv.rpm1m} / {srv.rpm5m}</strong></div>
                      <div>Avg Latency: <strong className="mono">{srv.avgLatencyMs} ms</strong></div>
                      <div>Errors: <strong className="mono" style={{ color: srv.errors > 0 ? "var(--eh-danger)" : "inherit" }}>{srv.errors} ({srv.errorRate}%)</strong></div>
                      <div>RAM (RSS): <strong className="mono">{srv.memoryRssMb} MB / 512 MB</strong></div>
                      <div>Active Now: <strong className="mono">{srv.activeRequests}</strong></div>
                    </div>

                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11.5, color: "var(--eh-ink-muted)", borderTop: "1px solid var(--eh-border-soft)", paddingTop: 8 }}>
                      <span>Uptime: <strong className="mono">{formatUptime(srv.uptimeSec)}</strong></span>
                      <span>Last hit: <strong>{srv.lastRequestAt ? new Date(srv.lastRequestAt).toLocaleTimeString() : "Waiting for traffic"}</strong></span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  )
}
