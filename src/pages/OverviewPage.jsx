import React, { useCallback, useEffect, useState } from "react"
import { Pause, Play, RefreshCw } from "lucide-react"
import adminApi from "../api/adminApi"
import { useAdminAuth } from "../context/AdminAuthContext"
import ManualModeNotice from "../components/ManualModeNotice"
import { SimpleBarChart, TrafficSeriesChart } from "../components/Charts"

const RANGES = ["15m", "1h", "6h", "24h", "3d"]

export default function OverviewPage() {
  const { manualMode } = useAdminAuth()
  const [range, setRange] = useState("1h")
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [paused, setPaused] = useState(true)
  const [loggingBusy, setLoggingBusy] = useState(false)

  const toggleLogging = async (nextMode) => {
    setLoggingBusy(true)
    try {
      await adminApi.post("/ops/switches", {
        loggingMode: nextMode,
        loggingDurationMinutes: nextMode === "full" ? 60 : 0,
        reason: `Overview toggle -> ${nextMode}`
      })
      load(true)
    } catch (err) {
      setError(err?.response?.data?.message || "Failed to update logging mode")
    } finally {
      setLoggingBusy(false)
    }
  }

  const load = useCallback(async (forceRefresh = false) => {
    setLoading(true)
    setError("")
    try {
      const res = await adminApi.get("/overview", {
        params: { range, ...(forceRefresh ? { refresh: "true" } : {}) }
      })
      setData(res.data?.data || null)
    } catch (err) {
      setError(err?.response?.data?.message || "Failed to load overview metrics")
    } finally {
      setLoading(false)
    }
  }, [range])

  useEffect(() => {
    if (!manualMode) {
      load()
    }
  }, [load, manualMode])

  useEffect(() => {
    const onRefresh = () => load(true)
    window.addEventListener("admin:refresh", onRefresh)
    return () => window.removeEventListener("admin:refresh", onRefresh)
  }, [load])

  useEffect(() => {
    if (paused || manualMode) return
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") load()
    }, 30000)
    return () => clearInterval(timer)
  }, [paused, manualMode, load])

  const emailPct =
    data?.emails?.dailyLimit > 0
      ? Math.min(100, Math.round((data.emails.sentToday / data.emails.dailyLimit) * 100))
      : 0

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800 }}>Platform Overview</h1>
          <div style={{ fontSize: 12.5, color: "var(--eh-ink-muted)", marginTop: 2 }}>
            {data?.dataAsOf ? `Data as of ${new Date(data.dataAsOf).toLocaleTimeString()}` : "Loading metrics..."}
          </div>
        </div>

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <div style={{ display: "flex", background: "#fff", border: "1px solid var(--eh-border)", borderRadius: 10, padding: 3 }}>
            {RANGES.map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRange(r)}
                className="eh-btn eh-btn-sm"
                style={{
                  background: range === r ? "var(--eh-orange)" : "transparent",
                  color: range === r ? "#fff" : "var(--eh-ink-body)",
                  border: "none"
                }}
              >
                {r}
              </button>
            ))}
          </div>

          <button
            type="button"
            className="eh-btn eh-btn-secondary eh-btn-sm"
            onClick={() => setPaused((p) => !p)}
            disabled={manualMode}
            title={manualMode ? "Switch to Auto Load to enable background polling" : "Toggle 30s background polling"}
          >
            {paused ? <Play size={14} /> : <Pause size={14} />}
            {paused ? "Auto-Poll Off (30s)" : "Pause Poll"}
          </button>

          <button type="button" className="eh-btn eh-btn-primary eh-btn-sm" disabled={loading} onClick={() => load(true)}>
            <RefreshCw size={14} className={loading ? "eh-spin" : ""} /> {loading ? "Loading..." : "Refresh"}
          </button>
        </div>
      </div>

      {error && <div className="eh-alert eh-alert-danger">{error}</div>}
      {data?.loggingStatus && (
        <div
          className="eh-card"
          style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, padding: "10px 14px" }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <span className={`eh-badge ${data.loggingStatus.mode === "full" ? "eh-badge-success" : "eh-badge-warn"}`}>
              {data.loggingStatus.mode === "full" ? "Full Logging Active" : "Silent Mode · Errors Only"}
            </span>
            <span style={{ fontSize: 12.5, color: "var(--eh-ink-muted)" }}>
              {data.loggingStatus.mode === "full"
                ? "All traffic is being recorded."
                : "2xx requests skipped to save latency & DB writes. 4xx/5xx errors, emails, tokens, RAG & agent are still recorded."}
            </span>
          </div>
          <button
            type="button"
            className={`eh-btn eh-btn-sm ${data.loggingStatus.mode === "full" ? "eh-btn-secondary" : "eh-btn-primary"}`}
            disabled={loggingBusy}
            onClick={() => toggleLogging(data.loggingStatus.mode === "full" ? "errors_only" : "full")}
          >
            {loggingBusy
              ? "Updating..."
              : data.loggingStatus.mode === "full"
                ? "Switch to Silent (Errors Only)"
                : "Start Full Logging (1h)"}
          </button>
        </div>
      )}
      {data?.bufferHealth?.sheddingActive && (
        <div className="eh-alert eh-alert-warn">
          Redis log buffer exceeded LOG_BUFFER_MAX; load shedding is active (errors kept, success logs dropped).
        </div>
      )}

      {loading && !data ? (
        <div className="eh-card">Loading overview metrics...</div>
      ) : !data ? (
        <ManualModeNotice onFetch={() => load(false)} loading={loading} />
      ) : (
        <>
          <div className="eh-grid eh-grid-4">
            <div className="eh-kpi">
              <div className="eh-kpi-label">Total Requests ({range})</div>
              <div className="eh-kpi-value">{(data?.traffic?.totalRequests || 0).toLocaleString()}</div>
              <div className="eh-kpi-sub">
                2xx: {data?.traffic?.count2xx || 0} · 4xx: {data?.traffic?.count4xx || 0} · 5xx: {data?.traffic?.count5xx || 0}
              </div>
            </div>

            <div className="eh-kpi">
              <div className="eh-kpi-label">Error Rate</div>
              <div
                className="eh-kpi-value"
                style={{ color: (data?.traffic?.errorRate || 0) > 5 ? "var(--eh-danger)" : "var(--eh-ink)" }}
              >
                {data?.traffic?.errorRate ?? 0}%
              </div>
              <div className="eh-kpi-sub">{data?.traffic?.errorCount || 0} error responses</div>
            </div>

            <div className="eh-kpi">
              <div className="eh-kpi-label">Latency (approx)</div>
              <div className="eh-kpi-value">{data?.latency?.p95 ?? 0} ms</div>
              <div className="eh-kpi-sub">
                p50: {data?.latency?.p50 ?? 0}ms · p99: {data?.latency?.p99 ?? 0}ms
              </div>
            </div>

            <div className="eh-kpi">
              <div className="eh-kpi-label">Active / Unique Users</div>
              <div className="eh-kpi-value">{data?.users?.active5m ?? 0}</div>
              <div className="eh-kpi-sub">
                Unique today: {data?.users?.uniqueToday ?? 0} · IPs: {data?.users?.uniqueIpsToday ?? 0}
              </div>
            </div>
          </div>

          <div className="eh-grid eh-grid-2">
            <div className="eh-card">
              <div className="eh-card-header">
                <h2 className="eh-card-title">Traffic by Status Class</h2>
              </div>
              <TrafficSeriesChart series={data?.traffic?.series || []} />
            </div>

            <div className="eh-card">
              <div className="eh-card-header">
                <h2 className="eh-card-title">Registrations per Hour</h2>
              </div>
              <SimpleBarChart items={data?.registrationsPerHour || []} labelKey="hour" valueKey="count" />
            </div>
          </div>

          <div className="eh-grid eh-grid-2">
            <div className="eh-card">
              <div className="eh-card-header">
                <h2 className="eh-card-title">Email Delivery Gauge (Today)</h2>
                <span className="eh-badge eh-badge-orange">
                  {data?.emails?.sentToday || 0} / {data?.emails?.dailyLimit || 600}
                </span>
              </div>
              <div style={{ height: 12, background: "var(--eh-border-soft)", borderRadius: 999, overflow: "hidden", marginBottom: 12 }}>
                <div
                  style={{
                    width: `${emailPct}%`,
                    height: "100%",
                    background: emailPct >= 95 ? "var(--eh-danger)" : emailPct >= 80 ? "var(--eh-warn)" : "linear-gradient(90deg, #FF7A1A, #EA580C)"
                  }}
                />
              </div>
              <div style={{ display: "flex", gap: 16, flexWrap: "wrap", fontSize: 13 }}>
                <span>Sent: <strong>{data?.emails?.sentToday || 0}</strong></span>
                <span>Failed: <strong style={{ color: "var(--eh-danger)" }}>{data?.emails?.failedToday || 0}</strong></span>
                <span>Retried: <strong>{data?.emails?.retriedToday || 0}</strong></span>
                <span>Queued: <strong>{data?.emails?.queuedToday || 0}</strong></span>
              </div>
            </div>

            <div className="eh-card">
              <div className="eh-card-header">
                <h2 className="eh-card-title">Log Buffer Health</h2>
                <span className={`eh-badge ${data?.bufferHealth?.sheddingActive ? "eh-badge-danger" : "eh-badge-success"}`}>
                  {data?.bufferHealth?.sheddingActive ? "Shedding Active" : "Healthy"}
                </span>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 13.5 }}>
                <div>Redis Buffer Length: <strong className="mono">{data?.bufferHealth?.listLength ?? 0}</strong></div>
                <div>
                  Last Flush:{" "}
                  <strong>
                    {data?.bufferHealth?.lastFlushAt
                      ? new Date(data.bufferHealth.lastFlushAt).toLocaleString()
                      : "Not flushed yet"}
                  </strong>
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
