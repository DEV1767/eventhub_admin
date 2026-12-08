import React, { useEffect, useState } from "react"
import { useNavigate } from "react-router-dom"
import adminApi from "../api/adminApi"

export default function EndpointsPage() {
  const navigate = useNavigate()
  const [range, setRange] = useState("1h")
  const [sort, setSort] = useState("errorRate")
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")

  useEffect(() => {
    let active = true
    setLoading(true)
    adminApi
      .get("/endpoints", { params: { range, sort } })
      .then((res) => {
        if (active) setData(res.data?.data || null)
      })
      .catch((err) => {
        if (active) setError(err?.response?.data?.message || "Failed to load endpoints")
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [range, sort])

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
        </div>
      </div>

      {error && <div className="eh-alert eh-alert-danger">{error}</div>}

      <div className="eh-card">
        {loading ? (
          <div>Loading endpoints...</div>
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
