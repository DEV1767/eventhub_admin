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
  const [subForm, setSubForm] = useState({
    plan: "pay_as_you_go",
    customFreeTeamLimit: "",
    durationDays: 30,
    creditWalletAmount: 0,
    notes: ""
  })
  const [eventFreeLimitInput, setEventFreeLimitInput] = useState(15)
  const [walletForm, setWalletForm] = useState({ mode: "credit", amount: "", reason: "" })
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
        if (type === "events") Object.assign(editable, { title: d.record.title, venue: d.record.venue, status: d.record.status, registrationStatus: d.record.registrationStatus, maxParticipants: d.record.maxParticipants, freeTeamLimit: d.record.freeTeamLimit ?? 15, isSubscriptionFree: Boolean(d.record.isSubscriptionFree) })
        if (type === "users") Object.assign(editable, { name: d.record.name, collegename: d.record.collegename, department: d.record.department || "", role: d.record.role })
        if (type === "registrations") Object.assign(editable, { teamName: d.record.teamName, registrationStatus: d.record.registrationStatus, paymentStatus: d.record.paymentStatus })
        if (type === "expenses") Object.assign(editable, { title: d.record.title, approvalStatus: d.record.approvalStatus, paymentStatus: d.record.paymentStatus })
        setEditJson(JSON.stringify(editable, null, 2))
        if (type === "events") {
          setEventFreeLimitInput(d.record.freeTeamLimit ?? 15)
        }
        if (type === "users") {
          setSubForm({
            plan: d.record.subscription?.plan || "pay_as_you_go",
            customFreeTeamLimit: d.record.subscription?.customFreeTeamLimit ?? "",
            durationDays: 30,
            creditWalletAmount: 0,
            notes: d.record.subscription?.notes || ""
          })
        }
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

          <div style={{ marginTop: 16, paddingTop: 14, borderTop: "1px solid var(--eh-border-soft)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8, marginBottom: 10 }}>
              <strong style={{ fontSize: 13.5 }}>Subscription &amp; Free Team Quota Override</strong>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                <span className={`eh-badge ${rec.subscription?.isFreeOverride || rec.subscription?.plan !== "pay_as_you_go" ? "eh-badge-success" : "eh-badge-muted"}`}>
                  Plan: {rec.subscription?.plan || "pay_as_you_go"}
                  {rec.subscription?.isFreeOverride ? " (FREE)" : ""}
                </span>
                <span className="eh-badge eh-badge-muted">
                  Free Team Quota: {rec.subscription?.customFreeTeamLimit ?? "Global Default (15)"}
                </span>
                <span className="eh-badge eh-badge-orange">
                  Wallet: ₹{Number(rec.walletBalance || 0)}
                </span>
                {rec.subscription?.validUntil && (
                  <span className="eh-badge eh-badge-muted">
                    Valid until: {new Date(rec.subscription.validUntil).toLocaleDateString()}
                  </span>
                )}
              </div>
            </div>

            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 10 }}>
              <button
                type="button"
                className="eh-btn eh-btn-primary eh-btn-sm"
                onClick={() =>
                  runAction(
                    () =>
                      adminApi.post(`/users/${id}/subscription`, {
                        plan: "free_forever",
                        isFreeOverride: true,
                        unlockLockedTeams: true,
                        reason: "Admin granted permanent free subscription"
                      }),
                    "Granted permanent Free Subscription & unlocked pending teams"
                  )
                }
              >
                Make Subscription Free Forever
              </button>
              <button
                type="button"
                className="eh-btn eh-btn-secondary eh-btn-sm"
                onClick={() =>
                  runAction(
                    () =>
                      adminApi.post(`/users/${id}/subscription`, {
                        plan: "pro_monthly",
                        isFreeOverride: false,
                        durationDays: 30,
                        unlockLockedTeams: true,
                        reason: "Admin granted 30-day Pro subscription"
                      }),
                    "Granted 30-day Pro Subscription"
                  )
                }
              >
                Grant 30-Day Pro
              </button>
              <button
                type="button"
                className="eh-btn eh-btn-secondary eh-btn-sm"
                onClick={() =>
                  runAction(
                    () =>
                      adminApi.post(`/users/${id}/subscription`, {
                        plan: "campus_annual",
                        isFreeOverride: false,
                        durationDays: 365,
                        unlockLockedTeams: true,
                        reason: "Admin granted 1-Year Campus License"
                      }),
                    "Granted 1-Year Campus License"
                  )
                }
              >
                Grant 1-Year Campus
              </button>
              <button
                type="button"
                className="eh-btn eh-btn-secondary eh-btn-sm"
                onClick={() =>
                  runAction(
                    () =>
                      adminApi.post(`/users/${id}/subscription`, {
                        plan: "pay_as_you_go",
                        isFreeOverride: false,
                        customFreeTeamLimit: null,
                        reason: "Reverted to standard Pay-As-You-Go"
                      }),
                    "Reverted to standard Pay-As-You-Go"
                  )
                }
              >
                Reset to Pay-As-You-Go
              </button>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 8, alignItems: "end" }}>
              <div>
                <label style={{ display: "block", fontSize: 11, fontWeight: 700, marginBottom: 3 }}>Plan</label>
                <select
                  className="eh-select"
                  value={subForm.plan}
                  onChange={(e) => setSubForm((p) => ({ ...p, plan: e.target.value }))}
                >
                  <option value="pay_as_you_go">pay_as_you_go</option>
                  <option value="free_forever">free_forever</option>
                  <option value="pro_monthly">pro_monthly</option>
                  <option value="campus_annual">campus_annual</option>
                </select>
              </div>
              <div>
                <label style={{ display: "block", fontSize: 11, fontWeight: 700, marginBottom: 3 }}>Custom Free Team Size</label>
                <input
                  type="number"
                  min="0"
                  placeholder="Leave blank = global"
                  className="eh-input mono"
                  value={subForm.customFreeTeamLimit}
                  onChange={(e) => setSubForm((p) => ({ ...p, customFreeTeamLimit: e.target.value }))}
                />
              </div>
              <div>
                <label style={{ display: "block", fontSize: 11, fontWeight: 700, marginBottom: 3 }}>Duration (Days)</label>
                <input
                  type="number"
                  min="1"
                  className="eh-input mono"
                  value={subForm.durationDays}
                  onChange={(e) => setSubForm((p) => ({ ...p, durationDays: e.target.value }))}
                />
              </div>
              <div>
                <label style={{ display: "block", fontSize: 11, fontWeight: 700, marginBottom: 3 }}>Grant Wallet Credit (₹)</label>
                <input
                  type="number"
                  min="0"
                  className="eh-input mono"
                  value={subForm.creditWalletAmount}
                  onChange={(e) => setSubForm((p) => ({ ...p, creditWalletAmount: e.target.value }))}
                />
              </div>
              <button
                type="button"
                className="eh-btn eh-btn-primary eh-btn-sm"
                onClick={() =>
                  runAction(
                    () =>
                      adminApi.post(`/users/${id}/subscription`, {
                        plan: subForm.plan,
                        isFreeOverride: subForm.plan === "free_forever",
                        customFreeTeamLimit:
                          subForm.customFreeTeamLimit === "" ? null : Number(subForm.customFreeTeamLimit),
                        durationDays: Number(subForm.durationDays) || 30,
                        creditWalletAmount: Number(subForm.creditWalletAmount) || 0,
                        unlockLockedTeams: true,
                        notes: subForm.notes,
                        reason: "Custom admin subscription / wallet grant"
                      }),
                    "Custom subscription & quota settings applied"
                  )
                }
              >
                Apply Custom Plan
              </button>
            </div>

            <div style={{ marginTop: 14, paddingTop: 12, borderTop: "1px dashed var(--eh-border-soft)" }}>
              <div style={{ fontSize: 12.5, fontWeight: 800, marginBottom: 8 }}>
                Direct Wallet Balance Control (Current: ₹{Number(rec.walletBalance || 0).toLocaleString("en-IN")})
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 8, alignItems: "end" }}>
                <div>
                  <label style={{ display: "block", fontSize: 11, fontWeight: 700, marginBottom: 3 }}>Action Mode</label>
                  <select
                    className="eh-select"
                    value={walletForm.mode}
                    onChange={(e) => setWalletForm((p) => ({ ...p, mode: e.target.value }))}
                  >
                    <option value="credit">Add Credit (+)</option>
                    <option value="deduct">Deduct Balance (-)</option>
                    <option value="set">Set Exact Balance (=)</option>
                  </select>
                </div>
                <div>
                  <label style={{ display: "block", fontSize: 11, fontWeight: 700, marginBottom: 3 }}>Amount (₹)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="e.g. 500"
                    className="eh-input mono"
                    value={walletForm.amount}
                    onChange={(e) => setWalletForm((p) => ({ ...p, amount: e.target.value }))}
                  />
                </div>
                <div>
                  <label style={{ display: "block", fontSize: 11, fontWeight: 700, marginBottom: 3 }}>Reason</label>
                  <input
                    type="text"
                    placeholder="Optional audit note"
                    className="eh-input"
                    value={walletForm.reason}
                    onChange={(e) => setWalletForm((p) => ({ ...p, reason: e.target.value }))}
                  />
                </div>
                <button
                  type="button"
                  className="eh-btn eh-btn-secondary eh-btn-sm"
                  onClick={() =>
                    runAction(
                      () =>
                        adminApi.post(`/users/${id}/wallet`, {
                          mode: walletForm.mode,
                          amount: Number(walletForm.amount || 0),
                          reason: walletForm.reason
                        }),
                      "Wallet balance updated"
                    )
                  }
                >
                  Update Wallet
                </button>
              </div>
            </div>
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
            Registered: <strong>{rec.registeredCount} / {rec.maxParticipants}</strong> · Total Budget: <strong>₹{rec.budget?.totalSpent || 0} / ₹{rec.budget?.totalAllocated || 0}</strong> · Free Team Quota: <strong>{rec.freeTeamLimit ?? 15}</strong> {rec.isSubscriptionFree && <span className="eh-badge eh-badge-success" style={{ marginLeft: 6 }}>FREE EVENT OVERRIDE</span>}
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 12, padding: 10, borderRadius: 10, background: "var(--eh-bg-subtle)" }}>
            <label style={{ fontSize: 12, fontWeight: 700 }}>Event Free Team Size:</label>
            <input
              type="number"
              min="0"
              max="100000"
              className="eh-input mono"
              style={{ width: 100 }}
              value={eventFreeLimitInput}
              onChange={(e) => setEventFreeLimitInput(e.target.value)}
            />
            <button
              type="button"
              className="eh-btn eh-btn-secondary eh-btn-sm"
              onClick={() =>
                runAction(
                  () =>
                    adminApi.post(`/events/${id}/subscription`, {
                      freeTeamLimit: Number(eventFreeLimitInput),
                      unlockLockedTeams: true
                    }),
                  `Event free team size updated to ${eventFreeLimitInput}`
                )
              }
            >
              Update Team Limit
            </button>
            <button
              type="button"
              className={`eh-btn eh-btn-sm ${rec.isSubscriptionFree ? "eh-btn-secondary" : "eh-btn-primary"}`}
              onClick={() =>
                runAction(
                  () =>
                    adminApi.post(`/events/${id}/subscription`, {
                      isSubscriptionFree: !rec.isSubscriptionFree,
                      unlockLockedTeams: true
                    }),
                  !rec.isSubscriptionFree
                    ? "Event marked FREE (0% platform fee & unlocked all teams)"
                    : "Restored standard event commission rules"
                )
              }
            >
              {rec.isSubscriptionFree ? "Restore Commission Rules" : "Make Event Subscription Free"}
            </button>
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

      {type === "users" && (data.related?.walletTransactions || []).length > 0 && (
        <div className="eh-card">
          <h2 className="eh-card-title" style={{ marginBottom: 10 }}>
            Wallet Transaction History ({data.related.walletTransactions.length})
          </h2>
          <div style={{ overflowX: "auto" }}>
            <table className="eh-table">
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Type</th>
                  <th>Method</th>
                  <th>Amount</th>
                  <th>Balance After</th>
                  <th>Description</th>
                </tr>
              </thead>
              <tbody>
                {data.related.walletTransactions.map((tx) => (
                  <tr key={tx._id}>
                    <td style={{ fontSize: 12, whiteSpace: "nowrap" }}>{new Date(tx.createdAt).toLocaleString()}</td>
                    <td>
                      <span className={`eh-badge ${tx.type === "credit" ? "eh-badge-success" : "eh-badge-warn"}`}>
                        {tx.type}
                      </span>
                    </td>
                    <td><span className="eh-badge eh-badge-muted">{tx.paymentMethod}</span></td>
                    <td className="mono" style={{ fontWeight: 700 }}>
                      {tx.type === "credit" ? "+" : "-"}₹{Number(tx.amount || 0).toLocaleString("en-IN")}
                    </td>
                    <td className="mono">₹{Number(tx.balanceAfter || 0).toLocaleString("en-IN")}</td>
                    <td style={{ fontSize: 12 }}>
                      {tx.description || "—"}
                      {tx.razorpayPaymentId && <span className="mono" style={{ color: "var(--eh-ink-muted)", marginLeft: 6 }}>({tx.razorpayPaymentId})</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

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
