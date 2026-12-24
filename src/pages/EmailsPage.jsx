import React, { useCallback, useEffect, useState } from "react"
import { RefreshCw, Send } from "lucide-react"
import adminApi from "../api/adminApi"
import { useAdminAuth } from "../context/AdminAuthContext"
import ManualModeNotice from "../components/ManualModeNotice"

export default function EmailsPage() {
  const { manualMode } = useAdminAuth()
  const [status, setStatus] = useState("")
  const [data, setData] = useState(null)
  const [hasLoaded, setHasLoaded] = useState(false)
  const [loading, setLoading] = useState(false)
  const [resendingId, setResendingId] = useState(null)
  const [msg, setMsg] = useState("")
  const [err, setErr] = useState("")

  const load = useCallback(async (forceRefresh = false) => {
    setLoading(true)
    setErr("")
    try {
      const res = await adminApi.get("/emails", {
        params: { range: "24h", ...(status ? { status } : {}), ...(forceRefresh ? { refresh: "true" } : {}) }
      })
      setData(res.data?.data || null)
      setHasLoaded(true)
    } catch (e) {
      setErr(e?.response?.data?.message || "Failed to load emails")
    } finally {
      setLoading(false)
    }
  }, [status])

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

  const handleResend = async (id) => {
    if (resendingId) return
    setResendingId(id)
    setMsg("")
    setErr("")
    try {
      await adminApi.post(`/emails/${id}/resend`)
      setMsg("Notification email re-queued via QStash.")
      load()
    } catch (e) {
      setErr(e?.response?.data?.message || "Resend failed")
    } finally {
      setResendingId(null)
    }
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
        <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800 }}>Email Telemetry &amp; Resend</h1>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <select className="eh-select" style={{ width: 180 }} value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All Statuses</option>
            <option value="sent">Sent</option>
            <option value="failed">Failed</option>
            <option value="retried">Retried</option>
            <option value="queued">Queued</option>
          </select>
          <button type="button" className="eh-btn eh-btn-primary eh-btn-sm" onClick={() => load(true)} disabled={loading}>
            <RefreshCw size={14} /> Refresh
          </button>
        </div>
      </div>

      {err && <div className="eh-alert eh-alert-danger">{err}</div>}
      {msg && <div className="eh-alert eh-alert-success">{msg}</div>}

      <div className="eh-grid eh-grid-4">
        <div className="eh-kpi">
          <div className="eh-kpi-label">Sent Today</div>
          <div className="eh-kpi-value">{data?.today?.sent ?? 0}</div>
          <div className="eh-kpi-sub">Daily limit: {data?.today?.dailyLimit ?? 600}</div>
        </div>
        <div className="eh-kpi">
          <div className="eh-kpi-label">Failed Today</div>
          <div className="eh-kpi-value" style={{ color: "var(--eh-danger)" }}>{data?.today?.failed ?? 0}</div>
        </div>
        <div className="eh-kpi">
          <div className="eh-kpi-label">Retried Today</div>
          <div className="eh-kpi-value">{data?.today?.retried ?? 0}</div>
        </div>
        <div className="eh-kpi">
          <div className="eh-kpi-label">Queued Today</div>
          <div className="eh-kpi-value">{data?.today?.queued ?? 0}</div>
        </div>
      </div>

      <div className="eh-card">
        {loading ? (
          <div>Loading email logs...</div>
        ) : !hasLoaded ? (
          <ManualModeNotice onFetch={() => load(false)} loading={loading} />
        ) : !(data?.items || []).length ? (
          <div style={{ color: "var(--eh-ink-muted)" }}>No email events recorded.</div>
        ) : (
          <div className="eh-table-wrap">
            <table className="eh-table">
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Type</th>
                  <th>Masked Recipient</th>
                  <th>Status</th>
                  <th>Retries</th>
                  <th>Error</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((item) => {
                  const canResend = ["REGISTRATION_CONFIRMED", "EXPENSE_APPROVED"].includes(item.type) && item.refId
                  return (
                    <tr key={item._id}>
                      <td style={{ fontSize: 12 }}>{new Date(item.timestamp).toLocaleString()}</td>
                      <td><span className="eh-badge eh-badge-orange">{item.type}</span></td>
                      <td className="mono">{item.maskedRecipient}</td>
                      <td>
                        <span className={`eh-badge ${item.status === "sent" ? "eh-badge-success" : item.status === "failed" ? "eh-badge-danger" : "eh-badge-warn"}`}>
                          {item.status}
                        </span>
                      </td>
                      <td>{item.retryCount}</td>
                      <td style={{ maxWidth: 280, minWidth: 180, fontSize: 11.5, color: "var(--eh-danger)", overflowWrap: "anywhere", wordBreak: "break-word", whiteSpace: "normal", lineHeight: 1.45 }}>
                        {item.error ? (
                          <div style={{ maxHeight: 84, overflowY: "auto", paddingRight: 4 }}>{item.error}</div>
                        ) : "—"}
                      </td>
                      <td style={{ whiteSpace: "nowrap" }}>
                        {canResend ? (
                          <button
                            type="button"
                            className="eh-btn eh-btn-secondary eh-btn-sm"
                            disabled={resendingId === item._id}
                            onClick={() => handleResend(item._id)}
                          >
                            {resendingId === item._id ? <RefreshCw size={12} className="eh-spin" /> : <Send size={12} />}
                            {resendingId === item._id ? "Sending..." : "Resend"}
                          </button>
                        ) : (
                          <span style={{ fontSize: 11.5, color: "var(--eh-ink-faint)" }}>—</span>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
