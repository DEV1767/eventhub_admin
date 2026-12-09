import React, { useCallback, useEffect, useState } from "react"
import { Link, useParams } from "react-router-dom"
import { Eye, RefreshCw, Trash2 } from "lucide-react"
import adminApi from "../api/adminApi"
import { useAdminAuth } from "../context/AdminAuthContext"
import ManualModeNotice from "../components/ManualModeNotice"
import StepUpModal from "../components/StepUpModal"

const SINGULAR = {
  events: "event",
  users: "user",
  registrations: "registration",
  expenses: "expense"
}

export default function RecordsPage() {
  const { manualMode } = useAdminAuth()
  const { type = "events" } = useParams()
  const [q, setQ] = useState("")
  const [status, setStatus] = useState("")
  const [items, setItems] = useState([])
  const [nextCursor, setNextCursor] = useState(null)
  const [selectedIds, setSelectedIds] = useState([])
  const [hasLoaded, setHasLoaded] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [msg, setMsg] = useState("")

  // Impact + delete modal
  const [deleteModal, setDeleteModal] = useState(null)
  const [deleteReason, setDeleteReason] = useState("")
  const [typedConfirm, setTypedConfirm] = useState("")
  const [bulkOp, setBulkOp] = useState("delete")
  const [stepUp, setStepUp] = useState({ open: false, action: "", target: null, summary: "", mode: "" })

  const load = useCallback(async (cursor = null, append = false, forceRefresh = false) => {
    setLoading(true)
    setError("")
    try {
      const params = { limit: 25, includeDeleted: "false" }
      if (q.trim()) params.q = q.trim()
      if (status) params.status = status
      if (cursor) params.cursor = cursor
      if (forceRefresh) params.refresh = "true"
      const res = await adminApi.get(`/${type}`, { params })
      const d = res.data?.data || {}
      setItems((prev) => (append ? [...prev, ...(d.items || [])] : d.items || []))
      setNextCursor(d.nextCursor || null)
      setHasLoaded(true)
      if (!append) setSelectedIds([])
    } catch (err) {
      setError(err?.response?.data?.message || `Failed to load ${type}`)
    } finally {
      setLoading(false)
    }
  }, [type, q, status])

  useEffect(() => {
    setQ("")
    setStatus("")
    setItems([])
    setNextCursor(null)
    setSelectedIds([])
    setHasLoaded(false)
    if (!manualMode) {
      load(null, false)
    }
  }, [type, manualMode]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const onRefresh = () => load(null, false, true)
    window.addEventListener("admin:refresh", onRefresh)
    return () => window.removeEventListener("admin:refresh", onRefresh)
  }, [load])

  const openImpactDelete = async (record) => {
    setError("")
    setDeleteReason("")
    setTypedConfirm("")
    try {
      const res = await adminApi.get(`/${type}/${record._id}/impact`)
      setDeleteModal({ record, impact: res.data?.data || {} })
    } catch (err) {
      setError(err?.response?.data?.message || "Failed to fetch impact summary")
    }
  }

  const recordLabel = (r) => r.title || r.name || r.teamName || r._id
  const hasMoney = (imp) => (imp?.paidAmount || 0) > 0 || (imp?.approvedAmount || 0) > 0

  const handleStepUpVerified = async (token) => {
    const mode = stepUp.mode
    setStepUp({ open: false, action: "", target: null, summary: "", mode: "" })
    setError("")
    setMsg("")
    try {
      if (mode === "deleteOne" && deleteModal) {
        await adminApi.delete(`/${type}/${deleteModal.record._id}`, {
          data: { reason: deleteReason.trim() },
          headers: { "X-StepUp-Token": token }
        })
        setDeleteModal(null)
        setMsg("Record moved to Trash.")
      } else if (mode === "purgeDirect" && deleteModal) {
        await adminApi.delete(`/${type}/${deleteModal.record._id}/purge`, {
          data: { reason: deleteReason.trim(), direct: true },
          headers: { "X-StepUp-Token": token }
        })
        setDeleteModal(null)
        setMsg("Record permanently deleted from mainDb.")
      } else if (mode === "bulk") {
        const res = await adminApi.post(
          "/bulk",
          { type, operation: bulkOp, ids: selectedIds, reason: "Bulk admin action" },
          { headers: { "X-StepUp-Token": token } }
        )
        const results = res.data?.data?.results || []
        const okCount = results.filter((r) => r.ok).length
        setMsg(`Bulk ${bulkOp}: ${okCount}/${results.length} succeeded.`)
      }
      load(null, false)
    } catch (err) {
      setError(err?.response?.data?.message || "Operation failed")
    }
  }

  const toggleId = (id) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : prev.length < 100 ? [...prev, id] : prev))
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
        <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800, textTransform: "capitalize" }}>{type}</h1>
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          {selectedIds.length > 0 && (
            <>
              <span className="eh-badge eh-badge-orange">{selectedIds.length} selected</span>
              <select className="eh-select" style={{ width: 130 }} value={bulkOp} onChange={(e) => setBulkOp(e.target.value)}>
                <option value="delete">Bulk Delete</option>
                {type === "users" && <option value="suspend">Bulk Suspend</option>}
                {type === "users" && <option value="unsuspend">Bulk Unsuspend</option>}
              </select>
              <button
                type="button"
                className="eh-btn eh-btn-danger eh-btn-sm"
                onClick={() =>
                  setStepUp({
                    open: true,
                    action: `bulk.${type}.${bulkOp}`,
                    target: { type: `bulk:${type}`, operation: bulkOp, ids: selectedIds },
                    summary: `Bulk ${bulkOp} on ${selectedIds.length} ${type}`,
                    mode: "bulk"
                  })
                }
              >
                Run Bulk
              </button>
            </>
          )}
          <button type="button" className="eh-btn eh-btn-primary eh-btn-sm" onClick={() => load(null, false, true)} disabled={loading}>
            <RefreshCw size={14} /> Refresh
          </button>
        </div>
      </div>

      {error && <div className="eh-alert eh-alert-danger">{error}</div>}
      {msg && <div className="eh-alert eh-alert-success">{msg}</div>}

      <div className="eh-card" style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        <input
          className="eh-input"
          style={{ flex: 1, minWidth: 200 }}
          placeholder={`Search ${type}...`}
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <input
          className="eh-input"
          style={{ width: 180 }}
          placeholder="Status filter"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
        />
        <button type="button" className="eh-btn eh-btn-primary" onClick={() => load(null, false)}>
          Search
        </button>
      </div>

      <div className="eh-card">
        {loading && items.length === 0 ? (
          <div>Loading {type}...</div>
        ) : !hasLoaded && items.length === 0 ? (
          <ManualModeNotice onFetch={() => load(null, false)} loading={loading} />
        ) : items.length === 0 ? (
          <div style={{ color: "var(--eh-ink-muted)" }}>No {type} found.</div>
        ) : (
          <>
            <div className="eh-table-wrap">
              <table className="eh-table">
                <thead>
                  <tr>
                    <th style={{ width: 32 }} />
                    <th>Name / Title</th>
                    <th>Details</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((r) => (
                    <tr key={r._id}>
                      <td>
                        <input type="checkbox" checked={selectedIds.includes(r._id)} onChange={() => toggleId(r._id)} />
                      </td>
                      <td>
                        <div style={{ fontWeight: 700 }}>{recordLabel(r)}</div>
                        <div className="mono" style={{ fontSize: 11, color: "var(--eh-ink-faint)" }}>{r._id}</div>
                      </td>
                      <td style={{ fontSize: 12.5 }}>
                        {r.email || r.venue || r.transactionId || r.category || "—"}
                        {r.amountPaid > 0 && ` · ₹${r.amountPaid}`}
                        {r.requestedAmount > 0 && ` · ₹${r.requestedAmount}`}
                      </td>
                      <td>
                        <span className="eh-badge eh-badge-orange">
                          {r.status || r.registrationStatus || r.approvalStatus || "active"}
                        </span>
                      </td>
                      <td style={{ display: "flex", gap: 6 }}>
                        <Link to={`/admin/records/${type}/${r._id}`} className="eh-btn eh-btn-secondary eh-btn-sm">
                          <Eye size={13} /> Inspect
                        </Link>
                        <button type="button" className="eh-btn eh-btn-danger eh-btn-sm" onClick={() => openImpactDelete(r)}>
                          <Trash2 size={13} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {nextCursor && (
              <div style={{ marginTop: 12, textAlign: "center" }}>
                <button type="button" className="eh-btn eh-btn-secondary" onClick={() => load(nextCursor, true)}>
                  Load More
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {deleteModal && (
        <div className="eh-modal-backdrop">
          <div className="eh-modal">
            <div className="eh-modal-head">
              <strong>Confirm Soft Delete</strong>
            </div>
            <div className="eh-modal-body">
              <div className="eh-alert eh-alert-warn">
                <div>
                  <strong>Impact Summary:</strong> {deleteModal.impact.registrations || 0} registrations,{" "}
                  ₹{deleteModal.impact.paidAmount || 0} paid, {deleteModal.impact.expenses || 0} expenses,{" "}
                  ₹{deleteModal.impact.approvedAmount || 0} approved, {deleteModal.impact.coordinators || 0} coordinators.
                </div>
              </div>
              <div>
                <label style={{ display: "block", fontSize: 12, fontWeight: 700, marginBottom: 4 }}>
                  Mandatory Reason
                </label>
                <input className="eh-input" value={deleteReason} onChange={(e) => setDeleteReason(e.target.value)} placeholder="Why is this being deleted?" />
              </div>
              {hasMoney(deleteModal.impact) && (
                <div>
                  <label style={{ display: "block", fontSize: 12, fontWeight: 700, marginBottom: 4 }}>
                    Financial record involved — type <code>{recordLabel(deleteModal.record)}</code> to confirm
                  </label>
                  <input className="eh-input" value={typedConfirm} onChange={(e) => setTypedConfirm(e.target.value)} />
                </div>
              )}
              <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, flexWrap: "wrap" }}>
                <button type="button" className="eh-btn eh-btn-secondary" onClick={() => setDeleteModal(null)}>Cancel</button>
                <button
                  type="button"
                  className="eh-btn eh-btn-secondary"
                  disabled={
                    !deleteReason.trim() ||
                    (hasMoney(deleteModal.impact) && typedConfirm.trim() !== recordLabel(deleteModal.record))
                  }
                  onClick={() =>
                    setStepUp({
                      open: true,
                      action: `${SINGULAR[type]}.delete`,
                      target: { type: SINGULAR[type], id: deleteModal.record._id },
                      summary: `Soft-delete ${SINGULAR[type]} ${recordLabel(deleteModal.record)} (move to Trash)`,
                      mode: "deleteOne"
                    })
                  }
                >
                  Move to Trash (OTP)
                </button>
                <button
                  type="button"
                  className="eh-btn eh-btn-danger"
                  disabled={
                    !deleteReason.trim() ||
                    (hasMoney(deleteModal.impact) && typedConfirm.trim() !== recordLabel(deleteModal.record))
                  }
                  onClick={() =>
                    setStepUp({
                      open: true,
                      action: `${SINGULAR[type]}.purge`,
                      target: { type: SINGULAR[type], id: deleteModal.record._id },
                      summary: `Permanently delete ${SINGULAR[type]} ${recordLabel(deleteModal.record)} from mainDb`,
                      mode: "purgeDirect"
                    })
                  }
                >
                  Delete from mainDb (OTP)
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <StepUpModal
        open={stepUp.open}
        action={stepUp.action}
        target={stepUp.target}
        summary={stepUp.summary}
        onClose={() => setStepUp({ open: false, action: "", target: null, summary: "", mode: "" })}
        onVerified={handleStepUpVerified}
      />
    </div>
  )
}
