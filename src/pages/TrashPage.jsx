import React, { useCallback, useEffect, useState } from "react"
import { RefreshCw, RotateCcw, Skull } from "lucide-react"
import adminApi from "../api/adminApi"
import { useAdminAuth } from "../context/AdminAuthContext"
import ManualModeNotice from "../components/ManualModeNotice"
import StepUpModal from "../components/StepUpModal"

const TABS = ["events", "users", "registrations", "expenses"]
const SINGULAR = { events: "event", users: "user", registrations: "registration", expenses: "expense" }

export default function TrashPage() {
  const { manualMode } = useAdminAuth()
  const [type, setType] = useState("events")
  const [items, setItems] = useState([])
  const [hasLoaded, setHasLoaded] = useState(false)
  const [loading, setLoading] = useState(false)
  const [restoringId, setRestoringId] = useState(null)
  const [error, setError] = useState("")
  const [msg, setMsg] = useState("")
  const [purgeTarget, setPurgeTarget] = useState(null)
  const [purgeReason, setPurgeReason] = useState("")
  const [stepUp, setStepUp] = useState({ open: false, action: "", target: null, summary: "" })

  const load = useCallback(async (forceRefresh = false) => {
    setLoading(true)
    setError("")
    try {
      const res = await adminApi.get(`/${type}`, {
        params: {
          includeDeleted: "true",
          onlyDeleted: "true",
          limit: 50,
          ...(forceRefresh ? { refresh: "true" } : {})
        }
      })
      setItems(res.data?.data?.items || [])
      setHasLoaded(true)
    } catch (err) {
      setError(err?.response?.data?.message || "Failed to load trash")
    } finally {
      setLoading(false)
    }
  }, [type])

  useEffect(() => {
    setItems([])
    setHasLoaded(false)
    if (!manualMode) {
      load()
    }
  }, [load, manualMode])

  useEffect(() => {
    const onRefresh = () => load(true)
    window.addEventListener("admin:refresh", onRefresh)
    return () => window.removeEventListener("admin:refresh", onRefresh)
  }, [load])

  const handleRestore = async (id) => {
    if (restoringId) return
    setRestoringId(id)
    setError("")
    setMsg("")
    try {
      await adminApi.post(`/${type}/${id}/restore`, { reason: "Restored from trash" })
      setMsg("Record restored successfully.")
      load()
    } catch (err) {
      setError(err?.response?.data?.message || "Restore failed")
    } finally {
      setRestoringId(null)
    }
  }

  const handlePurgeVerified = async (token) => {
    setStepUp({ open: false, action: "", target: null, summary: "" })
    if (!purgeTarget) return
    setError("")
    setMsg("")
    try {
      await adminApi.delete(`/${type}/${purgeTarget._id}/purge`, {
        data: { reason: purgeReason.trim() },
        headers: { "X-StepUp-Token": token }
      })
      setPurgeTarget(null)
      setPurgeReason("")
      setMsg("Record permanently purged.")
      load()
    } catch (err) {
      setError(err?.response?.data?.message || "Purge failed")
    }
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800 }}>Trash (Soft-Deleted Records)</h1>
          <div style={{ fontSize: 12.5, color: "var(--eh-ink-muted)" }}>
            Faculty-deleted events stay recoverable for 3 days. Restoring an event also restores its teams, passes, coordinators &amp; expenses to Faculty Dashboard.
          </div>
        </div>
        <button type="button" className="eh-btn eh-btn-primary eh-btn-sm" onClick={() => load(true)} disabled={loading}>
          <RefreshCw size={14} /> Refresh
        </button>
      </div>

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {TABS.map((t) => (
          <button
            key={t}
            type="button"
            className={`eh-btn eh-btn-sm ${type === t ? "eh-btn-primary" : "eh-btn-secondary"}`}
            style={{ textTransform: "capitalize" }}
            onClick={() => setType(t)}
          >
            {t}
          </button>
        ))}
      </div>

      {error && <div className="eh-alert eh-alert-danger">{error}</div>}
      {msg && <div className="eh-alert eh-alert-success">{msg}</div>}

      <div className="eh-card">
        {loading ? (
          <div>Loading deleted {type}...</div>
        ) : !hasLoaded ? (
          <ManualModeNotice onFetch={() => load(false)} loading={loading} />
        ) : items.length === 0 ? (
          <div style={{ color: "var(--eh-ink-muted)" }}>Trash is empty for {type}.</div>
        ) : (
          <div className="eh-table-wrap">
            <table className="eh-table">
              <thead>
                <tr>
                  <th>Record</th>
                  <th>Deleted At</th>
                  <th>Auto-Purge</th>
                  <th>Reason</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item._id}>
                    <td>
                      <strong>{item.title || item.name || item.teamName || item._id}</strong>
                      <div className="mono" style={{ fontSize: 11, color: "var(--eh-ink-faint)" }}>{item._id}</div>
                    </td>
                    <td style={{ fontSize: 12 }}>
                      {item.deletedAt ? new Date(item.deletedAt).toLocaleString() : "—"}
                    </td>
                    <td style={{ fontSize: 12 }}>
                      {item.purgeAt ? (
                        <span className="eh-badge eh-badge-warn">
                          {new Date(item.purgeAt).toLocaleString()}
                        </span>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td style={{ fontSize: 12.5 }}>{item.deleteReason || "—"}</td>
                    <td style={{ display: "flex", gap: 8 }}>
                      <button
                        type="button"
                        className="eh-btn eh-btn-secondary eh-btn-sm"
                        disabled={restoringId === item._id}
                        onClick={() => handleRestore(item._id)}
                      >
                        {restoringId === item._id ? (
                          <RefreshCw size={13} className="eh-spin" />
                        ) : (
                          <RotateCcw size={13} />
                        )}
                        {restoringId === item._id ? "Restoring..." : "Restore"}
                      </button>
                      <button
                        type="button"
                        className="eh-btn eh-btn-danger eh-btn-sm"
                        onClick={() => {
                          setPurgeTarget(item)
                          setPurgeReason("")
                        }}
                      >
                        <Skull size={13} /> Purge
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {purgeTarget && (
        <div className="eh-modal-backdrop">
          <div className="eh-modal">
            <div className="eh-modal-head">
              <strong>Permanent Purge (Irreversible)</strong>
            </div>
            <div className="eh-modal-body">
              <div className="eh-alert eh-alert-danger">
                Purge is permanently blocked if this registration or expense holds financial records.
              </div>
              <input
                className="eh-input"
                placeholder="Mandatory purge reason"
                value={purgeReason}
                onChange={(e) => setPurgeReason(e.target.value)}
              />
              <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
                <button type="button" className="eh-btn eh-btn-secondary" onClick={() => setPurgeTarget(null)}>Cancel</button>
                <button
                  type="button"
                  className="eh-btn eh-btn-danger"
                  disabled={!purgeReason.trim()}
                  onClick={() =>
                    setStepUp({
                      open: true,
                      action: `${SINGULAR[type]}.purge`,
                      target: { type: SINGULAR[type], id: purgeTarget._id },
                      summary: `Permanently purge ${SINGULAR[type]} ${purgeTarget._id}`
                    })
                  }
                >
                  Purge with OTP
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
        onClose={() => setStepUp({ open: false, action: "", target: null, summary: "" })}
        onVerified={handlePurgeVerified}
      />
    </div>
  )
}
