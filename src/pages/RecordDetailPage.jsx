import React, { useCallback, useEffect, useState } from "react"
import { Link, useParams } from "react-router-dom"
import { RefreshCw } from "lucide-react"
import adminApi from "../api/adminApi"
import { useAdminAuth } from "../context/AdminAuthContext"
import ManualModeNotice from "../components/ManualModeNotice"
import StepUpModal from "../components/StepUpModal"

export default function RecordDetailPage() {
  const { manualMode } = useAdminAuth()
  const { type, id } = useParams()
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [msg, setMsg] = useState("")
  const [editJson, setEditJson] = useState("")
  const [editReason, setEditReason] = useState("")
  const [statusReason, setStatusReason] = useState("")
  const [stepUp, setStepUp] = useState({ open: false, action: "", target: null, summary: "", payload: null })

  const load = useCallback(async (forceRefresh = false) => {
    setLoading(true)
    setError("")
    try {
      const res = await adminApi.get(`/${type}/${id}`, {
        params: forceRefresh ? { refresh: "true" } : {}
      })
      const d = res.data?.data || null
      setData(d)
      if (d?.record) {
        const editable = {}
        if (type === "events") Object.assign(editable, { title: d.record.title, venue: d.record.venue, status: d.record.status, registrationStatus: d.record.registrationStatus, maxParticipants: d.record.maxParticipants })
        if (type === "users") Object.assign(editable, { name: d.record.name, collegename: d.record.collegename, department: d.record.department || "", role: d.record.role })
        if (type === "registrations") Object.assign(editable, { teamName: d.record.teamName, registrationStatus: d.record.registrationStatus, paymentStatus: d.record.paymentStatus })
        if (type === "expenses") Object.assign(editable, { title: d.record.title, approvalStatus: d.record.approvalStatus, paymentStatus: d.record.paymentStatus })
        setEditJson(JSON.stringify(editable, null, 2))
      }
    } catch (err) {
      setError(err?.response?.data?.message || "Failed to load record")
    } finally {
      setLoading(false)
    }
  }, [type, id])

  useEffect(() => {
    setData(null)
    if (!manualMode) {
      load()
    }
  }, [load, manualMode])

  useEffect(() => {
    const onRefresh = () => load(true)
    window.addEventListener("admin:refresh", onRefresh)
    return () => window.removeEventListener("admin:refresh", onRefresh)
  }, [load])

  const submitPatch = async (stepUpToken = null) => {
    setError("")
    setMsg("")
    let parsed
    try {
      parsed = JSON.parse(editJson)
    } catch {
      setError("Invalid JSON in edit fields")
      return
    }

    const body = { ...parsed, updatedAt: data.record.updatedAt, reason: editReason }
    try {
      await adminApi.patch(`/${type}/${id}`, body, {
        headers: stepUpToken ? { "X-StepUp-Token": stepUpToken } : {}
      })
      setMsg("Record updated successfully.")
      load()
    } catch (err) {
      const resp = err?.response?.data
      if (err?.response?.status === 403 && resp?.code === "STEPUP_REQUIRED") {
        const targetType = type === "events" ? "event" : type === "users" ? "user" : type === "registrations" ? "registration" : "expense"
        setStepUp({
          open: true,
          action: resp.action,
          target: { type: targetType, id },
          summary: resp.summary,
          payload: body
        })
        return
      }
      if (err?.response?.status === 409) {
        setError("Conflict: Record was modified by another request. Reloading latest values...")
        load()
        return
      }
      setError(resp?.message || "Update failed")
    }
  }

  const runAction = async (fn, successMsg) => {
    setError("")
    setMsg("")
    try {
      await fn()
      setMsg(successMsg)
      load()
    } catch (err) {
      setError(err?.response?.data?.message || "Action failed")
    }
  }

  if (loading) return <div className="eh-card">Loading record...</div>
  if (!data?.record && error) return <div className="eh-alert eh-alert-danger">{error}</div>
  if (!data?.record) return <ManualModeNotice onFetch={() => load(false)} loading={loading} />

  const rec = data.record

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800 }}>
            {rec.title || rec.name || rec.teamName || rec._id}
          </h1>
          <div className="mono" style={{ fontSize: 12, color: "var(--eh-ink-muted)" }}>
            {type} · {rec._id} {rec.isDeleted && "· [SOFT DELETED]"}
          </div>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <button type="button" className="eh-btn eh-btn-primary eh-btn-sm" onClick={() => load(true)} disabled={loading}>
            <RefreshCw size={14} /> Refresh
          </button>
          <Link to={`/admin/manage/${type}`} className="eh-btn eh-btn-secondary eh-btn-sm">← Back to {type}</Link>
        </div>
      </div>

      {error && <div className="eh-alert eh-alert-danger">{error}</div>}
      {msg && <div className="eh-alert eh-alert-success">{msg}</div>}

      {/* Type-specific quick controls */}
      {type === "users" && (
        <div className="eh-card">
          <h2 className="eh-card-title" style={{ marginBottom: 10 }}>User Status &amp; Security Controls</h2>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 10 }}>
            <span className="eh-badge eh-badge-orange">Status: {rec.status || rec.accountStatus}</span>
            {rec.statusRef && <span className="eh-badge eh-badge-danger mono">Ref: {rec.statusRef}</span>}
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <input
              className="eh-input"
              style={{ maxWidth: 280 }}
              placeholder="Reason for suspend/restrict"
              value={statusReason}
              onChange={(e) => setStatusReason(e.target.value)}
            />
            <button type="button" className="eh-btn eh-btn-danger eh-btn-sm" onClick={() => runAction(() => adminApi.post(`/users/${id}/suspend`, { reason: statusReason || "Admin suspension" }), "User suspended")}>Suspend</button>
            <button type="button" className="eh-btn eh-btn-secondary eh-btn-sm" onClick={() => runAction(() => adminApi.post(`/users/${id}/restrict`, { reason: statusReason || "Admin restriction" }), "User restricted")}>Restrict</button>
            <button type="button" className="eh-btn eh-btn-primary eh-btn-sm" onClick={() => runAction(() => adminApi.post(`/users/${id}/unsuspend`), "User restored to active")}>Unsuspend</button>
            <button type="button" className="eh-btn eh-btn-secondary eh-btn-sm" onClick={() => runAction(() => adminApi.post(`/users/${id}/force-logout`), "User forced logout")}>Force Logout</button>
            <button type="button" className="eh-btn eh-btn-secondary eh-btn-sm" onClick={() => runAction(() => adminApi.post(`/users/${id}/resend-verification`), "Verification email sent")}>Resend Verification</button>
            <button type="button" className="eh-btn eh-btn-secondary eh-btn-sm" onClick={() => runAction(() => adminApi.post(`/users/${id}/trigger-password-reset`), "Password reset email sent")}>Trigger Password Reset</button>
          </div>
        </div>
      )}

      {type === "events" && (
        <div className="eh-card">
          <div className="eh-card-header">
            <h2 className="eh-card-title">Budget Categories &amp; Fix Actions</h2>
            <div style={{ display: "flex", gap: 8 }}>
              <button type="button" className="eh-btn eh-btn-secondary eh-btn-sm" onClick={() => runAction(() => adminApi.post(`/events/${id}/recount-teams`), "Event registration count recalculated")}>Recount Teams</button>
              <button type="button" className="eh-btn eh-btn-primary eh-btn-sm" onClick={() => runAction(() => adminApi.post(`/events/${id}/recalculate-budget`), "Event budget recalculated")}>Recalculate Budget</button>
            </div>
          </div>
          <div style={{ fontSize: 13, marginBottom: 10 }}>
            Registered: <strong>{rec.registeredCount} / {rec.maxParticipants}</strong> · Total Budget: <strong>₹{rec.budget?.totalSpent || 0} / ₹{rec.budget?.totalAllocated || 0}</strong>
          </div>
          <div style={{ display: "grid", gap: 8 }}>
            {(rec.budget?.categories || []).map((c) => {
              const pct = c.allocatedAmount > 0 ? Math.min(100, Math.round((c.spentAmount / c.allocatedAmount) * 100)) : 0
              return (
                <div key={c.name}>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12 }}>
                    <strong>{c.name}</strong>
                    <span>₹{c.spentAmount} / ₹{c.allocatedAmount} ({pct}%)</span>
                  </div>
                  <div style={{ height: 8, background: "var(--eh-border-soft)", borderRadius: 999, overflow: "hidden" }}>
                    <div style={{ width: `${pct}%`, height: "100%", background: pct >= 90 ? "var(--eh-danger)" : "var(--eh-orange)" }} />
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {type === "registrations" && (
        <div className="eh-card">
          <div className="eh-card-header">
            <h2 className="eh-card-title">Payment &amp; Fix Actions</h2>
            <button type="button" className="eh-btn eh-btn-primary eh-btn-sm" onClick={() => runAction(() => adminApi.post(`/registrations/${id}/confirm-stuck`, { reason: "Confirmed from admin detail" }), "Stuck registration confirmed")}>
              Confirm Stuck Registration
            </button>
          </div>
          <div style={{ fontSize: 13 }}>
            Status: <strong>{rec.registrationStatus}</strong> · Payment: <strong>{rec.paymentStatus}</strong> · Method: <strong>{rec.paymentMethod}</strong> · UTR: <strong className="mono">{rec.transactionId || "—"}</strong>
          </div>
          {rec.paymentScreenshot?.url && (
            <div style={{ marginTop: 12 }}>
              <a href={rec.paymentScreenshot.url} target="_blank" rel="noreferrer" className="eh-btn eh-btn-secondary eh-btn-sm">
                View Payment Proof →
              </a>
            </div>
          )}
        </div>
      )}

      {type === "expenses" && rec.bill?.url && (
        <div className="eh-card">
          <h2 className="eh-card-title" style={{ marginBottom: 8 }}>Expense Bill Receipt</h2>
          <a href={rec.bill.url} target="_blank" rel="noreferrer" className="eh-btn eh-btn-secondary eh-btn-sm">
            Open Bill Receipt ({rec.bill.fileType}) →
          </a>
        </div>
      )}

      <div className="eh-grid eh-grid-2">
        <div className="eh-card">
          <h2 className="eh-card-title" style={{ marginBottom: 10 }}>Edit Allowlisted Fields (Optimistic Concurrency)</h2>
          <textarea className="eh-textarea mono" rows={8} value={editJson} onChange={(e) => setEditJson(e.target.value)} />
          <input className="eh-input" style={{ marginTop: 8 }} placeholder="Reason (mandatory for financial overrides)" value={editReason} onChange={(e) => setEditReason(e.target.value)} />
          <button type="button" className="eh-btn eh-btn-primary" style={{ marginTop: 10 }} onClick={() => submitPatch(null)}>
            Save Changes
          </button>
        </div>

        <div className="eh-card">
          <h2 className="eh-card-title" style={{ marginBottom: 10 }}>Audit History ({(data.auditHistory || []).length})</h2>
          <div style={{ maxHeight: 280, overflowY: "auto", display: "flex", flexDirection: "column", gap: 8 }}>
            {(data.auditHistory || []).length === 0 ? (
              <div style={{ fontSize: 13, color: "var(--eh-ink-muted)" }}>No audit history for this record.</div>
            ) : (
              data.auditHistory.map((a) => (
                <div key={a._id} style={{ padding: 10, background: "var(--eh-bg-subtle)", borderRadius: 10, fontSize: 12 }}>
                  <div><span className="eh-badge eh-badge-orange mono">{a.action}</span> · <strong>{a.status}</strong></div>
                  <div style={{ color: "var(--eh-ink-muted)", marginTop: 4 }}>{a.adminEmail || "system"} · {new Date(a.createdAt).toLocaleString()}</div>
                  {a.reason && <div style={{ marginTop: 2 }}>Reason: {a.reason}</div>}
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {type === "users" && (data.related?.recentRequests || []).length > 0 && (
        <div className="eh-card">
          <h2 className="eh-card-title" style={{ marginBottom: 10 }}>Recent Requests (from logDb)</h2>
          {data.related.recentRequests.map((r) => (
            <div key={r.requestId} style={{ padding: "6px 0", borderBottom: "1px solid var(--eh-border-soft)", fontSize: 12.5 }}>
              <Link to={`/admin/trace/${r.requestId}`} className="mono" style={{ color: "var(--eh-orange-dark)", fontWeight: 700 }}>
                {r.method} {r.route}
              </Link>{" "}
              · HTTP {r.status} · {r.durationMs}ms · {new Date(r.timestamp).toLocaleString()}
            </div>
          ))}
        </div>
      )}

      <StepUpModal
        open={stepUp.open}
        action={stepUp.action}
        target={stepUp.target}
        summary={stepUp.summary}
        onClose={() => setStepUp({ open: false, action: "", target: null, summary: "", payload: null })}
        onVerified={(token) => submitPatch(token)}
      />
    </div>
  )
}
