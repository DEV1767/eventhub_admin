import React, { useCallback, useEffect, useState } from "react"
import { Pause, Play, RefreshCw, ShieldAlert, Zap } from "lucide-react"
import adminApi from "../api/adminApi"
import { useAdminAuth } from "../context/AdminAuthContext"
import ManualModeNotice from "../components/ManualModeNotice"

function toLocalDateTimeInput(ts) {
  if (!ts) return ""
  const d = new Date(Number(ts))
  if (Number.isNaN(d.getTime())) return ""
  const pad = (n) => String(n).padStart(2, "0")
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export default function LiveOpsPage() {
  const { manualMode } = useAdminAuth()
  const [data, setData] = useState(null)
  const [rateLimits, setRateLimits] = useState({})
  const [loading, setLoading] = useState(false)
  const [paused, setPaused] = useState(true)
  const [msg, setMsg] = useState("")
  const [err, setErr] = useState("")
  const [banIp, setBanIp] = useState("")
  const [banReason, setBanReason] = useState("")
  const [pausedEventsInput, setPausedEventsInput] = useState("")
  const [maintenanceUntilInput, setMaintenanceUntilInput] = useState("")
  const [maintenanceMessageInput, setMaintenanceMessageInput] = useState("")
  const [savingMaintenanceConfig, setSavingMaintenanceConfig] = useState(false)
  const [billingForm, setBillingForm] = useState({
    defaultFreeTeamLimit: 15,
    lowFeeCommissionPercent: 4,
    highFeeCommissionPercent: 2,
    commissionThreshold: 1500,
    hallPassResendLimit: 3
  })
  const [savingBilling, setSavingBilling] = useState(false)
  const [busyAction, setBusyAction] = useState("")

  const load = useCallback(async (forceRefresh = false) => {
    setLoading(true)
    setErr("")
    try {
      const [liveRes, rlRes] = await Promise.all([
        adminApi.get("/ops/live", { params: forceRefresh ? { refresh: "true" } : {} }),
        adminApi.get("/ops/rate-limits")
      ])
      const live = liveRes.data?.data || null
      setData(live)
      setRateLimits(rlRes.data?.data || {})
      if (live?.switches?.pausedEventIds) {
        setPausedEventsInput(live.switches.pausedEventIds.join(", "))
      }
      if (live?.switches) {
        setMaintenanceUntilInput(toLocalDateTimeInput(live.switches.maintenanceUntil))
        setMaintenanceMessageInput(live.switches.maintenanceMessage || "")
      }
      if (live?.billing) {
        setBillingForm({
          defaultFreeTeamLimit: live.billing.defaultFreeTeamLimit ?? 15,
          lowFeeCommissionPercent: live.billing.lowFeeCommissionPercent ?? 4,
          highFeeCommissionPercent: live.billing.highFeeCommissionPercent ?? 2,
          commissionThreshold: live.billing.commissionThreshold ?? 1500,
          hallPassResendLimit: live.billing.hallPassResendLimit ?? 3
        })
      }
    } catch (e) {
      setErr(e?.response?.data?.message || "Failed to load Live Ops")
    } finally {
      setLoading(false)
    }
  }, [])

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

  useEffect(() => {
    if (paused || manualMode) return
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") load()
    }, 15000)
    return () => clearInterval(timer)
  }, [paused, manualMode, load])

  const toggleSwitch = async (patch, label) => {
    if (busyAction || !window.confirm(`Confirm switch update: ${label}?`)) return
    setBusyAction(`switch:${label}`)
    setMsg("")
    setErr("")
    try {
      await adminApi.post("/ops/switches", { ...patch, reason: `Live Ops toggle: ${label}` })
      setMsg(`Updated ${label}. Takes effect across instances within ~10s.`)
      await load()
    } catch (e) {
      setErr(e?.response?.data?.message || "Switch update failed")
    } finally {
      setBusyAction("")
    }
  }

  const handleSaveMaintenanceConfig = async (e) => {
    e.preventDefault()
    setSavingMaintenanceConfig(true)
    setMsg("")
    setErr("")
    try {
      const parsedTs = maintenanceUntilInput
        ? new Date(maintenanceUntilInput).getTime()
        : null
      if (maintenanceUntilInput && (!Number.isFinite(parsedTs) || parsedTs <= 0)) {
        setErr("Please enter a valid expected return date and time.")
        setSavingMaintenanceConfig(false)
        return
      }
      await adminApi.post("/ops/switches", {
        maintenanceUntil: parsedTs,
        maintenanceMessage: maintenanceMessageInput.trim(),
        reason: "Updated maintenance schedule & message from Live Ops"
      })
      setMsg("Maintenance schedule and message saved.")
      load(true)
    } catch (e2) {
      setErr(e2?.response?.data?.message || "Failed to save maintenance schedule")
    } finally {
      setSavingMaintenanceConfig(false)
    }
  }

  const handleClearMaintenanceConfig = async () => {
    setSavingMaintenanceConfig(true)
    setMsg("")
    setErr("")
    try {
      await adminApi.post("/ops/switches", {
        maintenanceUntil: null,
        maintenanceMessage: "",
        reason: "Cleared maintenance schedule & message from Live Ops"
      })
      setMaintenanceUntilInput("")
      setMaintenanceMessageInput("")
      setMsg("Maintenance schedule and message cleared.")
      load(true)
    } catch (e2) {
      setErr(e2?.response?.data?.message || "Failed to clear maintenance schedule")
    } finally {
      setSavingMaintenanceConfig(false)
    }
  }

  const handleBanIp = async (e) => {
    e.preventDefault()
    if (busyAction || !banIp.trim() || !banReason.trim()) return
    setBusyAction("banIp")
    setErr("")
    setMsg("")
    try {
      await adminApi.post("/ops/ban-ip", { ip: banIp.trim(), reason: banReason.trim(), durationMinutes: 60 })
      setBanIp("")
      setBanReason("")
      setMsg("IP banned for 60 minutes.")
      await load()
    } catch (e2) {
      setErr(e2?.response?.data?.message || "Failed to ban IP")
    } finally {
      setBusyAction("")
    }
  }

  const handleSaveBilling = async (e) => {
    e.preventDefault()
    setSavingBilling(true)
    setErr("")
    setMsg("")
    try {
      await adminApi.put("/ops/billing", {
        defaultFreeTeamLimit: Number(billingForm.defaultFreeTeamLimit),
        lowFeeCommissionPercent: Number(billingForm.lowFeeCommissionPercent),
        highFeeCommissionPercent: Number(billingForm.highFeeCommissionPercent),
        commissionThreshold: Number(billingForm.commissionThreshold),
        hallPassResendLimit: Number(billingForm.hallPassResendLimit),
        reason: "Updated free team quota, commission tiers & hall pass resend limit from Live Ops"
      })
      setMsg("Global Free Team Size, commission & hall pass resend limit saved.")
      load(true)
    } catch (e2) {
      setErr(e2?.response?.data?.message || "Failed to update free team size config")
    } finally {
      setSavingBilling(false)
    }
  }

  const switches = data?.switches || {}

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800 }}>Event-Day Live Ops</h1>
          <div style={{ fontSize: 12.5, color: "var(--eh-ink-muted)" }}>
            Auto-refreshes every 15s while visible. {data?.dataAsOf && `Data as of ${new Date(data.dataAsOf).toLocaleTimeString()}`}
          </div>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <button
            type="button"
            className="eh-btn eh-btn-secondary eh-btn-sm"
            onClick={() => setPaused((p) => !p)}
            disabled={manualMode}
            title={manualMode ? "Switch to Auto Load to enable background polling" : "Toggle 15s background polling"}
          >
            {paused ? <Play size={14} /> : <Pause size={14} />}
            {paused ? "Auto-Poll Off (15s)" : "Pause Poll"}
          </button>
          <button type="button" className="eh-btn eh-btn-primary eh-btn-sm" onClick={() => load(true)}>
            <RefreshCw size={14} /> Refresh
          </button>
        </div>
      </div>

      {err && <div className="eh-alert eh-alert-danger">{err}</div>}
      {msg && <div className="eh-alert eh-alert-success">{msg}</div>}

      {loading && !data ? (
        <div className="eh-card">Loading Live Ops...</div>
      ) : !data ? (
        <ManualModeNotice onFetch={() => load(false)} loading={loading} />
      ) : (
        <>
          <div className="eh-grid eh-grid-4">
            <div className="eh-kpi">
              <div className="eh-kpi-label">Registrations (This Hr)</div>
              <div className="eh-kpi-value">{data?.registrationsThisHour ?? 0}</div>
            </div>
            <div className="eh-kpi">
              <div className="eh-kpi-label">Active Users (5m)</div>
              <div className="eh-kpi-value">{data?.activeUsers5m ?? 0}</div>
            </div>
            <div className="eh-kpi">
              <div className="eh-kpi-label">Register Health (15m)</div>
              <div className="eh-kpi-value">{data?.endpointHealth?.register?.errorRate ?? 0}% err</div>
              <div className="eh-kpi-sub">p95: {data?.endpointHealth?.register?.p95 ?? 0}ms · {data?.endpointHealth?.register?.count ?? 0} req</div>
            </div>
            <div className="eh-kpi">
              <div className="eh-kpi-label">Payment Health (15m)</div>
              <div className="eh-kpi-value">{data?.endpointHealth?.payment?.errorRate ?? 0}% err</div>
              <div className="eh-kpi-sub">p95: {data?.endpointHealth?.payment?.p95 ?? 0}ms · {data?.endpointHealth?.payment?.count ?? 0} req</div>
            </div>
          </div>

          <div className="eh-grid eh-grid-2">
            <div className="eh-card">
              <div className="eh-card-header">
                <h2 className="eh-card-title"><Zap size={16} style={{ verticalAlign: "middle", marginRight: 6, color: "var(--eh-orange)" }} />Kill Switches</h2>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {[
                  { key: "maintenance", label: "Maintenance Mode", val: Boolean(switches.maintenance), dangerOnTrue: true },
                  { key: "razorpayEnabled", label: "Razorpay Checkout", val: switches.razorpayEnabled !== false },
                  { key: "aiEnabled", label: "AI Chat Assistant", val: switches.aiEnabled !== false },
                  { key: "uploadsEnabled", label: "File Uploads", val: switches.uploadsEnabled !== false }
                ].map((sw) => (
                  <div key={sw.key} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 12px", background: "var(--eh-bg-subtle)", borderRadius: 10 }}>
                    <strong>{sw.label}</strong>
                    <button
                      type="button"
                      className={`eh-btn eh-btn-sm ${sw.dangerOnTrue ? (sw.val ? "eh-btn-danger" : "eh-btn-secondary") : (sw.val ? "eh-btn-primary" : "eh-btn-danger")}`}
                      onClick={() => toggleSwitch({ [sw.key]: !sw.val }, `${sw.label} -> ${!sw.val}`)}
                    >
                      {sw.val ? "ON" : "OFF"}
                    </button>
                  </div>
                ))}

                <form
                  onSubmit={handleSaveMaintenanceConfig}
                  style={{ display: "flex", flexDirection: "column", gap: 8, padding: "10px 12px", background: "var(--eh-bg-subtle)", borderRadius: 10 }}
                >
                  <div style={{ fontSize: 12.5, fontWeight: 700 }}>Maintenance Countdown &amp; Message</div>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                    <div>
                      <label style={{ display: "block", fontSize: 11, color: "var(--eh-ink-muted)", marginBottom: 4 }}>
                        Expected Return Date &amp; Time
                      </label>
                      <input
                        type="datetime-local"
                        className="eh-input"
                        value={maintenanceUntilInput}
                        onChange={(e) => setMaintenanceUntilInput(e.target.value)}
                      />
                    </div>
                    <div>
                      <label style={{ display: "block", fontSize: 11, color: "var(--eh-ink-muted)", marginBottom: 4 }}>
                        Maintenance Message (Optional)
                      </label>
                      <input
                        type="text"
                        className="eh-input"
                        placeholder="e.g. Upgrading registration servers..."
                        value={maintenanceMessageInput}
                        onChange={(e) => setMaintenanceMessageInput(e.target.value)}
                      />
                    </div>
                  </div>
                  <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
                    <button
                      type="button"
                      className="eh-btn eh-btn-secondary eh-btn-sm"
                      disabled={savingMaintenanceConfig}
                      onClick={handleClearMaintenanceConfig}
                    >
                      Clear
                    </button>
                    <button
                      type="submit"
                      className="eh-btn eh-btn-primary eh-btn-sm"
                      disabled={savingMaintenanceConfig}
                    >
                      {savingMaintenanceConfig ? "Saving..." : "Save Schedule"}
                    </button>
                  </div>
                </form>

                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap", padding: "8px 12px", background: "var(--eh-bg-subtle)", borderRadius: 10 }}>
                  <div>
                    <strong>HTTP Logging Mode</strong>
                    <div style={{ fontSize: 11.5, color: "var(--eh-ink-muted)" }}>
                      {switches.loggingMode === "full"
                        ? switches.loggingUntil
                          ? `Full logging until ${new Date(switches.loggingUntil).toLocaleTimeString()}`
                          : "Full logging (all requests)"
                        : "Silent (4xx/5xx errors only, 200 skipped)"}
                    </div>
                  </div>
                  <div style={{ display: "flex", gap: 6 }}>
                    <button
                      type="button"
                      className={`eh-btn eh-btn-sm ${switches.loggingMode === "full" ? "eh-btn-primary" : "eh-btn-secondary"}`}
                      onClick={() =>
                        toggleSwitch(
                          switches.loggingMode === "full"
                            ? { loggingMode: "errors_only", loggingDurationMinutes: 0 }
                            : { loggingMode: "full", loggingDurationMinutes: 60 },
                          switches.loggingMode === "full" ? "Logging -> Silent (Errors Only)" : "Logging -> Full (1h)"
                        )
                      }
                    >
                      {switches.loggingMode === "full" ? "Full (1h/On)" : "Silent (Errors)"}
                    </button>
                  </div>
                </div>

                <div style={{ display: "flex", gap: 8, marginTop: 4 }}>
                  <input
                    className="eh-input mono"
                    placeholder="Paused Event IDs (comma-separated)"
                    value={pausedEventsInput}
                    onChange={(e) => setPausedEventsInput(e.target.value)}
                  />
                  <button
                    type="button"
                    className="eh-btn eh-btn-secondary eh-btn-sm"
                    onClick={() =>
                      toggleSwitch(
                        { pausedEventIds: pausedEventsInput.split(",").map((s) => s.trim()).filter(Boolean) },
                        "Paused Event IDs"
                      )
                    }
                  >
                    Save
                  </button>
                </div>
              </div>
            </div>

            <div className="eh-card">
              <div className="eh-card-header">
                <h2 className="eh-card-title"><ShieldAlert size={16} style={{ verticalAlign: "middle", marginRight: 6, color: "var(--eh-danger)" }} />IP Bans &amp; Quick Ban</h2>
              </div>
              <form onSubmit={handleBanIp} style={{ display: "flex", gap: 8, marginBottom: 12, flexWrap: "wrap" }}>
                <input className="eh-input mono" style={{ flex: 1, minWidth: 130 }} placeholder="IP address" value={banIp} onChange={(e) => setBanIp(e.target.value)} />
                <input className="eh-input" style={{ flex: 1, minWidth: 150 }} placeholder="Reason" value={banReason} onChange={(e) => setBanReason(e.target.value)} />
                <button type="submit" className="eh-btn eh-btn-danger eh-btn-sm">Ban IP (1h)</button>
              </form>

              {(data?.bans || []).length === 0 ? (
                <div style={{ fontSize: 13, color: "var(--eh-ink-muted)" }}>No active IP bans.</div>
              ) : (
                data.bans.map((b) => (
                  <div key={b.ip} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "6px 0", borderBottom: "1px solid var(--eh-border-soft)", fontSize: 12.5 }}>
                    <div><strong className="mono">{b.ip}</strong> · {b.reason}</div>
                    <button
                      type="button"
                      className="eh-btn eh-btn-secondary eh-btn-sm"
                      disabled={busyAction === `unblock:${b.ip}`}
                      onClick={async () => {
                        setBusyAction(`unblock:${b.ip}`)
                        try {
                          await adminApi.post("/ops/unblock-ip", { ip: b.ip })
                          await load()
                        } catch (e2) {
                          setErr(e2?.response?.data?.message || "Failed to unblock IP")
                        } finally {
                          setBusyAction("")
                        }
                      }}
                    >
                      {busyAction === `unblock:${b.ip}` ? "Unblocking..." : "Unblock"}
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="eh-grid eh-grid-2">
            <div className="eh-card">
              <h2 className="eh-card-title" style={{ marginBottom: 10 }}>Needs Review Queue ({(data?.needsReview || []).length})</h2>
              {(data?.needsReview || []).length === 0 ? (
                <div style={{ fontSize: 13, color: "var(--eh-ink-muted)" }}>No auto-flagged users pending review.</div>
              ) : (
                data.needsReview.map((u) => (
                  <div key={u._id} style={{ padding: "8px 0", borderBottom: "1px solid var(--eh-border-soft)", fontSize: 12.5 }}>
                    <div><strong>{u.name}</strong> ({u.email}) · <span className="eh-badge eh-badge-warn">{u.status}</span></div>
                    <div style={{ color: "var(--eh-ink-muted)", margin: "4px 0" }}>{u.statusReason}</div>
                    <div style={{ display: "flex", gap: 6 }}>
                      {["keep", "extend", "lift"].map((decision) => (
                        <button
                          key={decision}
                          type="button"
                          className="eh-btn eh-btn-secondary eh-btn-sm"
                          disabled={Boolean(busyAction)}
                          onClick={async () => {
                            setBusyAction(`review:${u._id}:${decision}`)
                            try {
                              await adminApi.post(`/ops/needs-review/${u._id}/resolve`, { decision })
                              await load()
                            } catch (e2) {
                              setErr(e2?.response?.data?.message || "Failed to resolve review")
                            } finally {
                              setBusyAction("")
                            }
                          }}
                        >
                          {busyAction === `review:${u._id}:${decision}` ? "Saving..." : decision}
                        </button>
                      ))}
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="eh-card">
              <h2 className="eh-card-title" style={{ marginBottom: 10 }}>Recent Alerts</h2>
              {(data?.recentAlerts || []).length === 0 ? (
                <div style={{ fontSize: 13, color: "var(--eh-ink-muted)" }}>No alerts triggered recently.</div>
              ) : (
                data.recentAlerts.map((a) => (
                  <div key={a._id} style={{ padding: "8px 0", borderBottom: "1px solid var(--eh-border-soft)", fontSize: 12.5 }}>
                    <span className={`eh-badge ${a.severity === "critical" ? "eh-badge-danger" : "eh-badge-warn"}`} style={{ marginRight: 6 }}>
                      {a.severity}
                    </span>
                    <strong>{a.title}</strong>
                    <div style={{ color: "var(--eh-ink-muted)", marginTop: 2 }}>{a.message}</div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="eh-card">
            <div className="eh-card-header" style={{ marginBottom: 10 }}>
              <h2 className="eh-card-title">Global Free Team Size, Commission &amp; Pass Limits</h2>
              <span className="eh-badge eh-badge-orange">
                Quota: {billingForm.defaultFreeTeamLimit} teams · Pass Resends: {billingForm.hallPassResendLimit}
              </span>
            </div>
            <form onSubmit={handleSaveBilling} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 10, alignItems: "end" }}>
              <div>
                <label style={{ display: "block", fontSize: 11.5, fontWeight: 700, marginBottom: 4 }}>
                  Free Team Size (Per Event)
                </label>
                <input
                  type="number"
                  min="0"
                  max="100000"
                  className="eh-input mono"
                  value={billingForm.defaultFreeTeamLimit}
                  onChange={(e) => setBillingForm((p) => ({ ...p, defaultFreeTeamLimit: e.target.value }))}
                />
              </div>
              <div>
                <label style={{ display: "block", fontSize: 11.5, fontWeight: 700, marginBottom: 4 }}>
                  Fee &lt; Threshold (%)
                </label>
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  max="50"
                  className="eh-input mono"
                  value={billingForm.lowFeeCommissionPercent}
                  onChange={(e) => setBillingForm((p) => ({ ...p, lowFeeCommissionPercent: e.target.value }))}
                />
              </div>
              <div>
                <label style={{ display: "block", fontSize: 11.5, fontWeight: 700, marginBottom: 4 }}>
                  Fee &ge; Threshold (%)
                </label>
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  max="50"
                  className="eh-input mono"
                  value={billingForm.highFeeCommissionPercent}
                  onChange={(e) => setBillingForm((p) => ({ ...p, highFeeCommissionPercent: e.target.value }))}
                />
              </div>
              <div>
                <label style={{ display: "block", fontSize: 11.5, fontWeight: 700, marginBottom: 4 }}>
                  Threshold Amount (₹)
                </label>
                <input
                  type="number"
                  min="1"
                  max="1000000"
                  className="eh-input mono"
                  value={billingForm.commissionThreshold}
                  onChange={(e) => setBillingForm((p) => ({ ...p, commissionThreshold: e.target.value }))}
                />
              </div>
              <div>
                <label style={{ display: "block", fontSize: 11.5, fontWeight: 700, marginBottom: 4 }}>
                  Hall Pass Resend Limit
                </label>
                <input
                  type="number"
                  min="1"
                  max="100"
                  className="eh-input mono"
                  value={billingForm.hallPassResendLimit}
                  onChange={(e) => setBillingForm((p) => ({ ...p, hallPassResendLimit: e.target.value }))}
                />
              </div>
              <button type="submit" disabled={savingBilling} className="eh-btn eh-btn-primary">
                {savingBilling ? "Saving..." : "Save Limits Config"}
              </button>
            </form>
          </div>

          <div className="eh-card">
            <h2 className="eh-card-title" style={{ marginBottom: 10 }}>Live Rate-Limit Config</h2>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 10 }}>
              {Object.entries(rateLimits).map(([name, cfg]) => (
                <div key={name} style={{ padding: 10, background: "var(--eh-bg-subtle)", borderRadius: 10, fontSize: 12.5 }}>
                  <div style={{ fontWeight: 800, color: "var(--eh-orange-dark)" }}>{name}</div>
                  <div className="mono">limit: {cfg.limit} / {cfg.windowSec}s ({cfg.keyMode})</div>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  )
}
