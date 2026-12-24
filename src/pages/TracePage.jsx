import React, { useEffect, useState } from "react"
import { Link, useLocation, useNavigate, useParams } from "react-router-dom"
import { Pin, PinOff, Search, Trash2 } from "lucide-react"
import adminApi from "../api/adminApi"
import { useAdminAuth } from "../context/AdminAuthContext"
import ManualModeNotice from "../components/ManualModeNotice"

export default function TracePage() {
  const { manualMode } = useAdminAuth()
  const { requestId: paramId } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const [queryId, setQueryId] = useState(paramId || "")
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(false)
  const [busyAction, setBusyAction] = useState("")
  const [error, setError] = useState("")

  const fetchTrace = async (rid) => {
    if (!rid) return
    setLoading(true)
    setError("")
    try {
      const res = await adminApi.get(`/logs/${encodeURIComponent(rid)}`)
      setData(res.data?.data || null)
    } catch (err) {
      setData(null)
      setError(err?.response?.data?.message || "Trace not found")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    setQueryId(paramId || "")
    setData(null)
    if (paramId && (!manualMode || location.state?.manualTrigger)) {
      fetchTrace(paramId)
    }
  }, [paramId, manualMode, location.state])

  const handleSubmit = (e) => {
    e.preventDefault()
    if (queryId.trim()) {
      navigate(`/admin/trace/${encodeURIComponent(queryId.trim())}`, { state: { manualTrigger: true } })
    }
  }

  const log = data?.log

  const handlePinToggle = async () => {
    if (!log || busyAction) return
    setBusyAction("pin")
    try {
      await adminApi.post(`/logs/${encodeURIComponent(log.requestId)}/${log.pinned ? "unpin" : "pin"}`)
      await fetchTrace(log.requestId)
    } catch (err) {
      setError(err?.response?.data?.message || "Failed to update pin state")
    } finally {
      setBusyAction("")
    }
  }

  const handleDelete = async () => {
    if (!log || busyAction || !window.confirm(`Delete log ${log.requestId}?`)) return
    setBusyAction("delete")
    try {
      await adminApi.delete(`/logs/${encodeURIComponent(log.requestId)}`)
      navigate("/admin/logs")
    } catch (err) {
      setError(err?.response?.data?.message || "Failed to delete log")
    } finally {
      setBusyAction("")
    }
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800 }}>Request Trace</h1>

      <form onSubmit={handleSubmit} className="eh-card" style={{ display: "flex", gap: 10 }}>
        <input
          className="eh-input mono"
          placeholder="Enter requestId (e.g., c1ee9f19-83ab-44ed-b593-852522d68106)"
          value={queryId}
          onChange={(e) => setQueryId(e.target.value)}
        />
        <button type="submit" className="eh-btn eh-btn-primary">
          <Search size={15} /> Find Trace
        </button>
      </form>

      {error && <div className="eh-alert eh-alert-danger">{error}</div>}
      {loading && <div className="eh-card">Loading trace...</div>}
      {!loading && !error && !log && paramId && manualMode && (
        <ManualModeNotice
          label={`On-Demand Mode — click Load Data to fetch trace ${paramId}.`}
          onFetch={() => fetchTrace(paramId)}
          loading={loading}
        />
      )}

      {log && (
        <>
          <div className="eh-card">
            <div className="eh-card-header">
              <div>
                <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                  <span className="eh-badge eh-badge-orange">{log.method}</span>
                  <span className="mono" style={{ fontWeight: 800, fontSize: 16 }}>{log.route}</span>
                  <span className={`eh-badge ${log.status >= 500 ? "eh-badge-danger" : log.status >= 400 ? "eh-badge-warn" : "eh-badge-success"}`}>
                    HTTP {log.status}
                  </span>
                  {log.pinned && <span className="eh-badge eh-badge-orange">Pinned</span>}
                  {log.serverName && <span className="eh-badge eh-badge-muted mono">{log.serverName}</span>}
                </div>
                <div className="mono" style={{ fontSize: 12, color: "var(--eh-ink-muted)", marginTop: 4 }}>
                  requestId: {log.requestId} · {new Date(log.timestamp).toLocaleString()}
                </div>
              </div>

              <div style={{ display: "flex", gap: 8 }}>
                <button type="button" className="eh-btn eh-btn-secondary eh-btn-sm" disabled={Boolean(busyAction)} onClick={handlePinToggle}>
                  {log.pinned ? <PinOff size={14} /> : <Pin size={14} />}
                  {busyAction === "pin" ? "Updating..." : log.pinned ? "Unpin" : "Pin"}
                </button>
                <button type="button" className="eh-btn eh-btn-danger eh-btn-sm" disabled={Boolean(busyAction)} onClick={handleDelete}>
                  <Trash2 size={14} /> {busyAction === "delete" ? "Deleting..." : "Delete Log"}
                </button>
              </div>
            </div>

            <div className="eh-grid eh-grid-4" style={{ marginBottom: 16 }}>
              <div style={{ padding: 12, background: "var(--eh-bg-subtle)", borderRadius: 12 }}>
                <div className="eh-kpi-label">Duration</div>
                <div style={{ fontWeight: 800, fontSize: 18 }}>{log.durationMs} ms</div>
              </div>
              <div style={{ padding: 12, background: "var(--eh-bg-subtle)", borderRadius: 12 }}>
                <div className="eh-kpi-label">User</div>
                <div style={{ fontWeight: 700, fontSize: 13 }}>
                  {log.user ? `${log.user.name} (${log.user.role})` : "Anonymous"}
                </div>
                {log.user?._id && !log.user.deletedFallback && log.actorType !== "admin" && (
                  <Link to={`/admin/records/users/${log.user._id}`} style={{ fontSize: 11.5, color: "var(--eh-orange-dark)" }}>
                    View User →
                  </Link>
                )}
              </div>
              <div style={{ padding: 12, background: "var(--eh-bg-subtle)", borderRadius: 12 }}>
                <div className="eh-kpi-label">Served By</div>
                <div className="mono" style={{ fontWeight: 700, fontSize: 13 }}>{log.serverName || "—"}</div>
                <div style={{ fontSize: 11.5, color: "var(--eh-ink-muted)", marginTop: 2 }}>IP: {log.ip || "—"}</div>
              </div>
              <div style={{ padding: 12, background: "var(--eh-bg-subtle)", borderRadius: 12 }}>
                <div className="eh-kpi-label">Affected Refs</div>
                <div style={{ display: "flex", flexDirection: "column", gap: 3, fontSize: 12 }}>
                  {log.refs?.eventId && (
                    <Link to={`/admin/records/events/${log.refs.eventId}`} style={{ color: "var(--eh-orange-dark)" }}>
                      Event {log.refs.eventId.slice(-6)} →
                    </Link>
                  )}
                  {log.refs?.registrationId && (
                    <Link to={`/admin/records/registrations/${log.refs.registrationId}`} style={{ color: "var(--eh-orange-dark)" }}>
                      Registration {log.refs.registrationId.slice(-6)} →
                    </Link>
                  )}
                  {log.refs?.expenseId && (
                    <Link to={`/admin/records/expenses/${log.refs.expenseId}`} style={{ color: "var(--eh-orange-dark)" }}>
                      Expense {log.refs.expenseId.slice(-6)} →
                    </Link>
                  )}
                  {!log.refs?.eventId && !log.refs?.registrationId && !log.refs?.expenseId && "None"}
                </div>
              </div>
            </div>

            <div style={{ marginBottom: 16 }}>
              <div className="eh-kpi-label" style={{ marginBottom: 8 }}>Timing Breakdown (ms)</div>
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                {Object.entries(log.timings || {}).map(([k, v]) => (
                  <div key={k} className="eh-badge eh-badge-orange mono">
                    {k}: {v} ms
                  </div>
                ))}
              </div>
            </div>

            {log.errorMessage && (
              <div>
                <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 6 }}>
                  <span className="eh-badge eh-badge-danger">{log.errorCategory || "Other"}</span>
                  <strong>{log.errorMessage}</strong>
                </div>
                {log.stack && (
                  <pre
                    style={{
                      background: "#0F172A",
                      color: "#F8FAFC",
                      padding: 14,
                      borderRadius: 12,
                      fontSize: 12,
                      overflowX: "auto",
                      margin: 0
                    }}
                  >
                    {log.stack}
                  </pre>
                )}
              </div>
            )}
          </div>

          <div className="eh-grid eh-grid-2">
            <div className="eh-card">
              <h3 className="eh-card-title" style={{ marginBottom: 10 }}>Same Error Fingerprint (Latest 10)</h3>
              {(data?.relatedRequests?.sameFingerprint || []).length === 0 ? (
                <div style={{ fontSize: 13, color: "var(--eh-ink-muted)" }}>None</div>
              ) : (
                data.relatedRequests.sameFingerprint.map((r) => (
                  <div key={r.requestId} style={{ padding: "6px 0", borderBottom: "1px solid var(--eh-border-soft)", fontSize: 12.5 }}>
                    <Link to={`/admin/trace/${r.requestId}`} className="mono" style={{ color: "var(--eh-orange-dark)", fontWeight: 700 }}>
                      {r.requestId.slice(0, 12)}…
                    </Link>{" "}
                    · {r.status} · {new Date(r.timestamp).toLocaleTimeString()}
                  </div>
                ))
              )}
            </div>

            <div className="eh-card">
              <h3 className="eh-card-title" style={{ marginBottom: 10 }}>Same User (±5 min)</h3>
              {(data?.relatedRequests?.sameUserNearby || []).length === 0 ? (
                <div style={{ fontSize: 13, color: "var(--eh-ink-muted)" }}>None</div>
              ) : (
                data.relatedRequests.sameUserNearby.map((r) => (
                  <div key={r.requestId} style={{ padding: "6px 0", borderBottom: "1px solid var(--eh-border-soft)", fontSize: 12.5 }}>
                    <Link to={`/admin/trace/${r.requestId}`} className="mono" style={{ color: "var(--eh-orange-dark)", fontWeight: 700 }}>
                      {r.method} {r.route}
                    </Link>{" "}
                    · {r.status} · {r.durationMs}ms
                  </div>
                ))
              )}
            </div>
          </div>
        </>
      )}
    </div>
  )
}
