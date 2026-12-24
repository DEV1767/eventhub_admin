import React, { useCallback, useEffect, useState } from "react"
import { Link } from "react-router-dom"
import { CheckCircle2, RefreshCw, RotateCcw } from "lucide-react"
import adminApi from "../api/adminApi"
import { useAdminAuth } from "../context/AdminAuthContext"
import ManualModeNotice from "../components/ManualModeNotice"

const CATEGORIES = ["", "Validation", "Auth", "RateLimit", "Payment", "Database", "Upload", "AI", "Queue", "Other"]

export default function ErrorsPage() {
  const { manualMode } = useAdminAuth()
  const [range, setRange] = useState("24h")
  const [category, setCategory] = useState("")
  const [resolved, setResolved] = useState("false")
  const [groups, setGroups] = useState([])
  const [dataAsOf, setDataAsOf] = useState("")
  const [hasLoaded, setHasLoaded] = useState(false)
  const [loading, setLoading] = useState(false)
  const [resolvingId, setResolvingId] = useState(null)
  const [error, setError] = useState("")

  const load = useCallback(async (forceRefresh = false) => {
    setLoading(true)
    setError("")
    try {
      const res = await adminApi.get("/error-groups", {
        params: {
          range,
          ...(category ? { category } : {}),
          ...(resolved !== "all" ? { resolved } : {}),
          ...(forceRefresh ? { refresh: "true" } : {})
        }
      })
      setGroups(res.data?.data?.groups || [])
      setDataAsOf(res.data?.data?.dataAsOf || "")
      setHasLoaded(true)
    } catch (err) {
      setError(err?.response?.data?.message || "Failed to load error groups")
    } finally {
      setLoading(false)
    }
  }, [range, category, resolved])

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

  const handleToggleResolve = async (g) => {
    const key = g._id || g.fingerprint
    if (resolvingId === key) return
    setResolvingId(key)
    try {
      await adminApi.post(`/error-groups/${g._id}/${g.resolved ? "unresolve" : "resolve"}`)
      load()
    } catch (err) {
      setError(err?.response?.data?.message || "Failed to update error group")
    } finally {
      setResolvingId(null)
    }
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800 }}>Error Groups</h1>
          <div style={{ fontSize: 12.5, color: "var(--eh-ink-muted)" }}>
            Grouped by normalized message + top stack frame. {dataAsOf && `Data as of ${new Date(dataAsOf).toLocaleTimeString()}`}
          </div>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <select className="eh-select" value={range} onChange={(e) => setRange(e.target.value)}>
            <option value="1h">1h</option>
            <option value="6h">6h</option>
            <option value="24h">24h</option>
            <option value="3d">3d</option>
          </select>
          <select className="eh-select" value={category} onChange={(e) => setCategory(e.target.value)}>
            {CATEGORIES.map((c) => (
              <option key={c || "all"} value={c}>{c || "All Categories"}</option>
            ))}
          </select>
          <select className="eh-select" value={resolved} onChange={(e) => setResolved(e.target.value)}>
            <option value="false">Open Only</option>
            <option value="true">Resolved</option>
            <option value="all">All</option>
          </select>
          <button type="button" className="eh-btn eh-btn-primary eh-btn-sm" onClick={() => load(true)} disabled={loading}>
            <RefreshCw size={14} /> Refresh
          </button>
        </div>
      </div>

      {error && <div className="eh-alert eh-alert-danger">{error}</div>}

      <div className="eh-card">
        {loading ? (
          <div>Loading error groups...</div>
        ) : !hasLoaded ? (
          <ManualModeNotice onFetch={() => load(false)} loading={loading} />
        ) : groups.length === 0 ? (
          <div style={{ color: "var(--eh-ink-muted)" }}>No matching error groups found.</div>
        ) : (
          <div className="eh-table-wrap">
            <table className="eh-table">
              <thead>
                <tr>
                  <th>Category &amp; Message</th>
                  <th>Count</th>
                  <th>Routes Affected</th>
                  <th>Sample Traces</th>
                  <th>Last Seen</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {groups.map((g) => (
                  <tr key={g._id || g.fingerprint}>
                    <td style={{ maxWidth: 340 }}>
                      <div style={{ display: "flex", gap: 6, marginBottom: 4 }}>
                        <span className="eh-badge eh-badge-danger">{g.category}</span>
                        {g.resolved && <span className="eh-badge eh-badge-success">Resolved</span>}
                      </div>
                      <div style={{ fontWeight: 700, fontSize: 13 }}>{g.message}</div>
                      <div className="mono" style={{ fontSize: 11, color: "var(--eh-ink-faint)" }}>{g.fingerprint}</div>
                    </td>
                    <td><strong>{g.count}</strong></td>
                    <td>
                      {(g.routesAffected?.length ? g.routesAffected : [g.route]).filter(Boolean).map((r) => (
                        <div key={r} className="mono" style={{ fontSize: 11.5 }}>{r}</div>
                      ))}
                    </td>
                    <td>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
                        {(g.sampleRequestIds || []).slice(0, 3).map((rid) => (
                          <Link
                            key={rid}
                            to={`/admin/trace/${encodeURIComponent(rid)}`}
                            className="eh-badge eh-badge-orange mono"
                          >
                            {rid.slice(0, 8)}…
                          </Link>
                        ))}
                      </div>
                    </td>
                    <td style={{ fontSize: 12, color: "var(--eh-ink-muted)" }}>
                      {g.lastSeen ? new Date(g.lastSeen).toLocaleString() : "—"}
                    </td>
                    <td>
                      <button
                        type="button"
                        className="eh-btn eh-btn-secondary eh-btn-sm"
                        disabled={resolvingId === (g._id || g.fingerprint)}
                        onClick={() => handleToggleResolve(g)}
                      >
                        {resolvingId === (g._id || g.fingerprint) ? (
                          <RefreshCw size={13} className="eh-spin" />
                        ) : g.resolved ? (
                          <RotateCcw size={13} />
                        ) : (
                          <CheckCircle2 size={13} />
                        )}
                        {resolvingId === (g._id || g.fingerprint)
                          ? "Updating..."
                          : g.resolved
                            ? "Reopen"
                            : "Resolve"}
                      </button>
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
