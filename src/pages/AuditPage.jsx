import React, { useCallback, useEffect, useState } from "react"
import { RefreshCw } from "lucide-react"
import adminApi from "../api/adminApi"
import { useAdminAuth } from "../context/AdminAuthContext"
import ManualModeNotice from "../components/ManualModeNotice"

export default function AuditPage() {
  const { manualMode } = useAdminAuth()
  const [filters, setFilters] = useState({ adminEmail: "", action: "", status: "" })
  const [items, setItems] = useState([])
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [expandedId, setExpandedId] = useState(null)
  const [hasLoaded, setHasLoaded] = useState(false)
  const [loading, setLoading] = useState(false)

  const load = useCallback(async (forceRefresh = false) => {
    setLoading(true)
    try {
      const params = { page, limit: 25 }
      if (forceRefresh) params.refresh = "true"
      Object.entries(filters).forEach(([k, v]) => {
        if (v) params[k] = v
      })
      const res = await adminApi.get("/audit", { params })
      const d = res.data?.data || {}
      setItems(d.items || [])
      setTotalPages(d.pagination?.totalPages || 1)
      setHasLoaded(true)
    } finally {
      setLoading(false)
    }
  }, [page, filters])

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
        <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800 }}>Admin Audit Trail (Append-Only)</h1>
        <button type="button" className="eh-btn eh-btn-primary eh-btn-sm" onClick={() => load(true)} disabled={loading}>
          <RefreshCw size={14} /> Refresh
        </button>
      </div>

      <div className="eh-card" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 10 }}>
        <input className="eh-input" placeholder="Admin Email" value={filters.adminEmail} onChange={(e) => setFilters({ ...filters, adminEmail: e.target.value })} />
        <input className="eh-input" placeholder="Action (e.g. user.delete)" value={filters.action} onChange={(e) => setFilters({ ...filters, action: e.target.value })} />
        <select className="eh-select" value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value })}>
          <option value="">All Statuses</option>
          <option value="done">done</option>
          <option value="pending">pending</option>
          <option value="failed">failed</option>
          <option value="unknown">unknown</option>
        </select>
        <button type="button" className="eh-btn eh-btn-primary" onClick={() => { setPage(1); load() }}>
          Filter
        </button>
      </div>

      <div className="eh-card">
        {loading ? (
          <div>Loading audit trail...</div>
        ) : !hasLoaded ? (
          <ManualModeNotice onFetch={() => load(false)} loading={loading} />
        ) : items.length === 0 ? (
          <div style={{ color: "var(--eh-ink-muted)" }}>No audit entries found.</div>
        ) : (
          <div className="eh-table-wrap">
            <table className="eh-table">
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Actor</th>
                  <th>Action</th>
                  <th>Target</th>
                  <th>Status</th>
                  <th>Diff</th>
                </tr>
              </thead>
              <tbody>
                {items.map((row) => (
                  <React.Fragment key={row._id}>
                    <tr>
                      <td style={{ fontSize: 12 }}>{new Date(row.createdAt).toLocaleString()}</td>
                      <td style={{ fontSize: 12.5 }}>
                        <strong>{row.actorType}</strong> · {row.adminEmail || "system"}
                      </td>
                      <td>
                        <span className="eh-badge eh-badge-orange mono">{row.action}</span>
                        {row.stepUp && <span className="eh-badge eh-badge-success" style={{ marginLeft: 6 }}>OTP</span>}
                      </td>
                      <td className="mono" style={{ fontSize: 12 }}>
                        {row.target?.type}: {row.target?.id || "—"}
                      </td>
                      <td>
                        <span className={`eh-badge ${row.status === "done" ? "eh-badge-success" : row.status === "failed" ? "eh-badge-danger" : "eh-badge-warn"}`}>
                          {row.status}
                        </span>
                        {row.resolutionNote && (
                          <div style={{ fontSize: 11, color: "var(--eh-danger)" }}>{row.resolutionNote}</div>
                        )}
                      </td>
                      <td>
                        <button
                          type="button"
                          className="eh-btn eh-btn-secondary eh-btn-sm"
                          onClick={() => setExpandedId(expandedId === row._id ? null : row._id)}
                        >
                          {expandedId === row._id ? "Hide" : "Inspect"}
                        </button>
                      </td>
                    </tr>
                    {expandedId === row._id && (
                      <tr>
                        <td colSpan={6} style={{ background: "var(--eh-bg-subtle)" }}>
                          <div style={{ fontSize: 12, marginBottom: 6 }}>
                            <strong>Reason:</strong> {row.reason || "—"} · <strong>IP:</strong> {row.ip || "—"} · <strong>Req:</strong> {row.requestId || "—"}
                          </div>
                          <pre style={{ margin: 0, fontSize: 11.5, overflowX: "auto" }}>
                            {JSON.stringify({ before: row.before, after: row.after, diff: row.diff, error: row.error }, null, 2)}
                          </pre>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 12 }}>
          <button type="button" className="eh-btn eh-btn-secondary eh-btn-sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
            Previous
          </button>
          <span style={{ fontSize: 12.5 }}>Page {page} of {totalPages}</span>
          <button type="button" className="eh-btn eh-btn-secondary eh-btn-sm" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
            Next
          </button>
        </div>
      </div>
    </div>
  )
}
