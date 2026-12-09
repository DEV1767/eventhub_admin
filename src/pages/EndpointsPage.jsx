import React, { useCallback, useEffect, useState } from "react"
import { useNavigate } from "react-router-dom"
import { RefreshCw } from "lucide-react"
import adminApi from "../api/adminApi"
import { useAdminAuth } from "../context/AdminAuthContext"
import ManualModeNotice from "../components/ManualModeNotice"

export default function EndpointsPage() {
  const { manualMode } = useAdminAuth()
  const navigate = useNavigate()
  const [range, setRange] = useState("1h")
  const [sort, setSort] = useState("errorRate")
  const [data, setData] = useState(null)
  const [hasLoaded, setHasLoaded] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")

  const load = useCallback(async (forceRefresh = false) => {
    setLoading(true)
    setError("")
    try {
      const res = await adminApi.get("/endpoints", {
        params: { range, sort, ...(forceRefresh ? { refresh: "true" } : {}) }
      })
      setData(res.data?.data || null)
      setHasLoaded(true)
    } catch (err) {
      setError(err?.response?.data?.message || "Failed to load endpoints")
    } finally {
      setLoading(false)
    }
  }, [range, sort])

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

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800 }}>Endpoints Performance</h1>
          <div style={{ fontSize: 12.5, color: "var(--eh-ink-muted)" }}>
            Percentiles are approximate (histogram bucket interpolation).{" "}
            {data?.dataAsOf && `Data as of ${new Date(data.dataAsOf).toLocaleTimeString()}`}
          </div>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <select className="eh-select" value={range} onChange={(e) => setRange(e.target.value)}>
            <option value="15m">Last 15m</option>
            <option value="1h">Last 1h</option>
            <option value="6h">Last 6h</option>
            <option value="24h">Last 24h</option>
            <option value="3d">Last 3d</option>
          </select>
          <select className="eh-select" value={sort} onChange={(e) => setSort(e.target.value)}>
            <option value="errorRate">Sort: Error Rate</option>
            <option value="errors">Sort: Error Count</option>
            <option value="count">Sort: Request Count</option>
            <option value="p95">Sort: p95 Latency</option>
            <option value="lastSeen">Sort: Last Seen</option>
          </select>
          <button type="button" className="eh-btn eh-btn-primary eh-btn-sm" onClick={() => load(true)} disabled={loading}>
            <RefreshCw size={14} /> Refresh
          </button>
        </div>
      </div>

      {error && <div className="eh-alert eh-alert-danger">{error}</div>}

      <div className="eh-card">
        {loading ? (
          <div>Loading endpoints...</div>
        ) : !hasLoaded ? (
          <ManualModeNotice onFetch={() => load(false)} loading={loading} />
        ) : !(data?.endpoints || []).length ? (
          <div style={{ color: "var(--eh-ink-muted)" }}>No endpoint traffic recorded in this range.</div>
        ) : (
          <div className="eh-table-wrap">
            <table className="eh-table">
              <thead>
                <tr>
                  <th>Endpoint</th>
                  <th>Count</th>
                  <th>4xx / 5xx</th>
                  <th>Error Rate</th>
                  <th>p50 / p95 / p99 (approx)</th>
                  <th>Top Error</th>
                  <th>Last Seen</th>
                </tr>
              </thead>
              <tbody>
                {data.endpoints.map((ep) => (
                  <tr
                    key={`${ep.method}-${ep.route}`}
                    style={{ cursor: "pointer" }}
                    onClick={() => navigate(`/admin/logs?route=${encodeURIComponent(ep.route)}&status=errors`)}
                  >
                    <td>
                      <span className="eh-badge eh-badge-orange" style={{ marginRight: 8 }}>{ep.method}</span>
                      <span className="mono" style={{ fontWeight: 700 }}>{ep.route}</span>
                    </td>
                    <td><strong>{ep.count}</strong></td>
                    <td>
                      <span className="eh-badge eh-badge-warn" style={{ marginRight: 6 }}>{ep.count4xx} 4xx</span>
                      <span className="eh-badge eh-badge-danger">{ep.count5xx} 5xx</span>
                    </td>
                    <td>
                      <strong style={{ color: ep.errorRate > 5 ? "var(--eh-danger)" : "inherit" }}>
                        {ep.errorRate}%
                      </strong>
                    </td>
                    <td className="mono" style={{ fontSize: 12 }}>
                      {ep.p50} / {ep.p95} / {ep.p99} ms
                    </td>
                    <td style={{ minWidth: 200, maxWidth: 340, whiteSpace: "normal", wordBreak: "break-word", fontSize: 12.5 }}>
                      {ep.topErrorGroup?.message || ep.lastErrorMessage || "—"}
                    </td>
                    <td style={{ fontSize: 12, color: "var(--eh-ink-muted)" }}>
                      {ep.lastSeen ? new Date(ep.lastSeen).toLocaleString() : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
