import React, { useCallback, useEffect, useState } from "react"
import { Link } from "react-router-dom"
import { RefreshCw, Search, Wallet } from "lucide-react"
import adminApi from "../api/adminApi"
import { useAdminAuth } from "../context/AdminAuthContext"
import ManualModeNotice from "../components/ManualModeNotice"

export default function WalletMonitorPage() {
  const { manualMode } = useAdminAuth()
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [msg, setMsg] = useState("")

  const [tab, setTab] = useState("wallets") // 'wallets' | 'transactions' | 'razorpay_orders'
  const [q, setQ] = useState("")
  const [txType, setTxType] = useState("all")
  const [txMethod, setTxMethod] = useState("all")

  // Quick wallet adjuster modal/panel state
  const [adjustTarget, setAdjustTarget] = useState(null)
  const [adjustMode, setAdjustMode] = useState("credit") // 'credit' | 'deduct' | 'set'
  const [adjustAmount, setAdjustAmount] = useState("")
  const [adjustReason, setAdjustReason] = useState("")
  const [savingAdjust, setSavingAdjust] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError("")
    try {
      const res = await adminApi.get("/wallet-monitor", {
        params: {
          ...(q.trim() ? { q: q.trim() } : {}),
          type: txType,
          method: txMethod,
          limit: 100
        }
      })
      setData(res.data?.data || null)
    } catch (err) {
      setError(err?.response?.data?.message || "Failed to load Wallet & Razorpay monitor")
    } finally {
      setLoading(false)
    }
  }, [q, txType, txMethod])

  useEffect(() => {
    if (!manualMode) {
      load()
    }
  }, [load, manualMode])

  useEffect(() => {
    const onRefresh = () => load()
    window.addEventListener("admin:refresh", onRefresh)
    return () => window.removeEventListener("admin:refresh", onRefresh)
  }, [load])

  const openAdjust = (userRow) => {
    setAdjustTarget(userRow)
    setAdjustMode("credit")
    setAdjustAmount("")
    setAdjustReason("")
    setError("")
    setMsg("")
  }

  const handleSubmitAdjust = async (e) => {
    e.preventDefault()
    if (!adjustTarget) return
    const num = Number(adjustAmount)
    if (!Number.isFinite(num) || num < 0) {
      setError("Enter a valid non-negative amount.")
      return
    }
    setSavingAdjust(true)
    setError("")
    setMsg("")
    try {
      const res = await adminApi.post(`/users/${adjustTarget._id}/wallet`, {
        mode: adjustMode,
        amount: num,
        reason: adjustReason.trim()
      })
      setMsg(res.data?.message || "Wallet updated successfully.")
      setAdjustTarget(null)
      await load()
    } catch (err) {
      setError(err?.response?.data?.message || "Failed to adjust wallet balance")
    } finally {
      setSavingAdjust(false)
    }
  }

  const summary = data?.summary || {}
  const transactions = data?.transactions || []
  const razorpayTeams = data?.razorpayTeams || []
  const walletUsers = data?.walletUsers || []

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800, display: "flex", alignItems: "center", gap: 8 }}>
              <Wallet size={21} style={{ color: "var(--eh-orange)" }} />
              Wallet &amp; Razorpay Monitor
            </h1>
            {data && (
              <span className={`eh-badge ${summary.razorpayConfigured ? "eh-badge-success" : "eh-badge-danger"}`}>
                Razorpay Keys: {summary.razorpayConfigured ? "Configured" : "Missing on Server"}
              </span>
            )}
          </div>
          <div style={{ fontSize: 12.5, color: "var(--eh-ink-muted)", marginTop: 2 }}>
            Monitor Razorpay wallet recharges, team checkout payments, faculty balances, and grant/deduct credits.
          </div>
        </div>

        <button type="button" className="eh-btn eh-btn-primary eh-btn-sm" onClick={load}>
          <RefreshCw size={14} /> Refresh
        </button>
      </div>

      {error && <div className="eh-alert eh-alert-danger">{error}</div>}
      {msg && <div className="eh-alert eh-alert-success">{msg}</div>}

      {loading && !data ? (
        <div className="eh-card">Loading Wallet &amp; Razorpay monitor...</div>
      ) : !data ? (
        <ManualModeNotice onFetch={load} loading={loading} />
      ) : (
        <>
          <div className="eh-grid eh-grid-4">
            <div className="eh-kpi">
              <div className="eh-kpi-label">Total Wallet Balance Held</div>
              <div className="eh-kpi-value">₹{Number(summary.totalHeldBalance || 0).toLocaleString("en-IN")}</div>
              <div className="eh-kpi-sub">{summary.walletHoldersCount || 0} account(s) with balance</div>
            </div>
            <div className="eh-kpi">
              <div className="eh-kpi-label">Razorpay Recharges</div>
              <div className="eh-kpi-value">₹{Number(summary.totalRazorpayRecharged || 0).toLocaleString("en-IN")}</div>
              <div className="eh-kpi-sub">{summary.razorpayRechargeCount || 0} completed recharge(s)</div>
            </div>
            <div className="eh-kpi">
              <div className="eh-kpi-label">Razorpay Team Checkouts</div>
              <div className="eh-kpi-value">₹{Number(summary.totalRazorpayEventPayments || 0).toLocaleString("en-IN")}</div>
              <div className="eh-kpi-sub">{summary.razorpayEventPaymentsCount || 0} verified registration(s)</div>
            </div>
            <div className="eh-kpi">
              <div className="eh-kpi-label">Wallet Debits / Locked Due</div>
              <div className="eh-kpi-value">₹{Number(summary.totalWalletDebits || 0).toLocaleString("en-IN")}</div>
              <div className="eh-kpi-sub">
                {summary.lockedTeamsCount || 0} locked team(s) · ₹{Number(summary.lockedUnlockBillTotal || 0).toLocaleString("en-IN")} due
              </div>
            </div>
          </div>

          <div className="eh-card" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              {[
                { id: "wallets", label: `Faculty Wallets (${walletUsers.length})` },
                { id: "transactions", label: `Wallet Ledger (${transactions.length})` },
                { id: "razorpay_orders", label: `Razorpay Event Payments (${razorpayTeams.length})` }
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`eh-btn eh-btn-sm ${tab === t.id ? "eh-btn-primary" : "eh-btn-secondary"}`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault()
                load()
              }}
              style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}
            >
              <div style={{ position: "relative" }}>
                <Search size={14} style={{ position: "absolute", left: 10, top: 10, color: "var(--eh-ink-muted)" }} />
                <input
                  className="eh-input"
                  style={{ paddingLeft: 30, minWidth: 220 }}
                  placeholder="Search name, email, payment ID..."
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                />
              </div>
              {tab === "transactions" && (
                <>
                  <select className="eh-select" style={{ width: 115 }} value={txType} onChange={(e) => setTxType(e.target.value)}>
                    <option value="all">All Types</option>
                    <option value="credit">Credits</option>
                    <option value="debit">Debits</option>
                  </select>
                  <select className="eh-select" style={{ width: 130 }} value={txMethod} onChange={(e) => setTxMethod(e.target.value)}>
                    <option value="all">All Methods</option>
                    <option value="razorpay">Razorpay</option>
                    <option value="wallet">Wallet</option>
                    <option value="system">Admin/System</option>
                  </select>
                </>
              )}
              <button type="submit" className="eh-btn eh-btn-secondary eh-btn-sm">
                Filter
              </button>
            </form>
          </div>

          {adjustTarget && (
            <div className="eh-card" style={{ borderColor: "var(--eh-orange)" }}>
              <div className="eh-card-header" style={{ marginBottom: 10 }}>
                <h2 className="eh-card-title">
                  Modify Wallet Balance — {adjustTarget.name} ({adjustTarget.email})
                </h2>
                <span className="eh-badge eh-badge-orange">
                  Current: ₹{Number(adjustTarget.walletBalance || 0).toLocaleString("en-IN")}
                </span>
              </div>
              <form onSubmit={handleSubmitAdjust} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 10, alignItems: "end" }}>
                <div>
                  <label style={{ display: "block", fontSize: 11.5, fontWeight: 700, marginBottom: 4 }}>Action Mode</label>
                  <select className="eh-select" value={adjustMode} onChange={(e) => setAdjustMode(e.target.value)}>
                    <option value="credit">Add Credit (+)</option>
                    <option value="deduct">Deduct Balance (-)</option>
                    <option value="set">Set Exact Balance (=)</option>
                  </select>
                </div>
                <div>
                  <label style={{ display: "block", fontSize: 11.5, fontWeight: 700, marginBottom: 4 }}>Amount (₹)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    className="eh-input mono"
                    placeholder="e.g. 500"
                    value={adjustAmount}
                    onChange={(e) => setAdjustAmount(e.target.value)}
                  />
                </div>
                <div>
                  <label style={{ display: "block", fontSize: 11.5, fontWeight: 700, marginBottom: 4 }}>Reason / Audit Note</label>
                  <input
                    type="text"
                    className="eh-input"
                    placeholder="e.g. Fest sponsorship credit / manual adjustment"
                    value={adjustReason}
                    onChange={(e) => setAdjustReason(e.target.value)}
                  />
                </div>
                <div style={{ display: "flex", gap: 8 }}>
                  <button type="submit" disabled={savingAdjust} className="eh-btn eh-btn-primary eh-btn-sm">
                    {savingAdjust ? "Saving..." : "Apply Update"}
                  </button>
                  <button type="button" className="eh-btn eh-btn-secondary eh-btn-sm" onClick={() => setAdjustTarget(null)}>
                    Cancel
                  </button>
                </div>
              </form>
            </div>
          )}

          {tab === "wallets" && (
            <div className="eh-card" style={{ overflowX: "auto" }}>
              <table className="eh-table">
                <thead>
                  <tr>
                    <th>User</th>
                    <th>Role / College</th>
                    <th>Subscription &amp; Free Quota</th>
                    <th>Wallet Balance</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {walletUsers.length === 0 ? (
                    <tr>
                      <td colSpan={5} style={{ textAlign: "center", color: "var(--eh-ink-muted)" }}>
                        No faculty/wallet users found.
                      </td>
                    </tr>
                  ) : (
                    walletUsers.map((u) => (
                      <tr key={u._id}>
                        <td>
                          <Link to={`/admin/records/users/${u._id}`} style={{ fontWeight: 700, color: "var(--eh-orange-dark)" }}>
                            {u.name}
                          </Link>
                          <div style={{ fontSize: 12, color: "var(--eh-ink-muted)" }}>{u.email}</div>
                        </td>
                        <td>
                          <span className="eh-badge eh-badge-muted">{u.role}</span>
                          <div style={{ fontSize: 12, color: "var(--eh-ink-muted)", marginTop: 2 }}>{u.collegename || "—"}</div>
                        </td>
                        <td>
                          <span className={`eh-badge ${u.subscription?.isFreeOverride || u.subscription?.plan !== "pay_as_you_go" ? "eh-badge-success" : "eh-badge-muted"}`}>
                            {u.subscription?.plan || "pay_as_you_go"}
                            {u.subscription?.isFreeOverride ? " (FREE)" : ""}
                          </span>
                          <div style={{ fontSize: 11.5, color: "var(--eh-ink-muted)", marginTop: 2 }}>
                            Free Quota: {u.subscription?.customFreeTeamLimit ?? "Global Default"}
                          </div>
                        </td>
                        <td className="mono" style={{ fontWeight: 800 }}>
                          ₹{Number(u.walletBalance || 0).toLocaleString("en-IN")}
                        </td>
                        <td>
                          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                            <button type="button" className="eh-btn eh-btn-primary eh-btn-sm" onClick={() => openAdjust(u)}>
                              Edit Wallet
                            </button>
                            <Link to={`/admin/records/users/${u._id}`} className="eh-btn eh-btn-secondary eh-btn-sm">
                              Subscription &amp; Detail
                            </Link>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          {tab === "transactions" && (
            <div className="eh-card" style={{ overflowX: "auto" }}>
              <table className="eh-table">
                <thead>
                  <tr>
                    <th>Time</th>
                    <th>User</th>
                    <th>Type / Method</th>
                    <th>Amount</th>
                    <th>Balance After</th>
                    <th>Razorpay IDs / Note</th>
                  </tr>
                </thead>
                <tbody>
                  {transactions.length === 0 ? (
                    <tr>
                      <td colSpan={6} style={{ textAlign: "center", color: "var(--eh-ink-muted)" }}>
                        No wallet transactions found.
                      </td>
                    </tr>
                  ) : (
                    transactions.map((tx) => (
                      <tr key={tx._id}>
                        <td style={{ fontSize: 12, whiteSpace: "nowrap" }}>{new Date(tx.createdAt).toLocaleString()}</td>
                        <td>
                          {tx.userId ? (
                            <Link to={`/admin/records/users/${tx.userId._id}`} style={{ fontWeight: 700, color: "var(--eh-orange-dark)" }}>
                              {tx.userId.name}
                            </Link>
                          ) : (
                            "—"
                          )}
                          <div style={{ fontSize: 11.5, color: "var(--eh-ink-muted)" }}>{tx.userId?.email}</div>
                        </td>
                        <td>
                          <span className={`eh-badge ${tx.type === "credit" ? "eh-badge-success" : "eh-badge-warn"}`} style={{ marginRight: 6 }}>
                            {tx.type}
                          </span>
                          <span className="eh-badge eh-badge-muted">{tx.paymentMethod}</span>
                        </td>
                        <td className="mono" style={{ fontWeight: 800 }}>
                          {tx.type === "credit" ? "+" : "-"}₹{Number(tx.amount || 0).toLocaleString("en-IN")}
                        </td>
                        <td className="mono">₹{Number(tx.balanceAfter || 0).toLocaleString("en-IN")}</td>
                        <td style={{ fontSize: 12 }}>
                          <div>{tx.description || "—"}</div>
                          {(tx.razorpayPaymentId || tx.razorpayOrderId) && (
                            <div className="mono" style={{ color: "var(--eh-ink-muted)", marginTop: 2 }}>
                              {tx.razorpayPaymentId ? `pay: ${tx.razorpayPaymentId}` : ""}{" "}
                              {tx.razorpayOrderId ? `ord: ${tx.razorpayOrderId}` : ""}
                            </div>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          {tab === "razorpay_orders" && (
            <div className="eh-card" style={{ overflowX: "auto" }}>
              <table className="eh-table">
                <thead>
                  <tr>
                    <th>Time</th>
                    <th>Team / Leader</th>
                    <th>Event</th>
                    <th>Paid / Fee</th>
                    <th>Status</th>
                    <th>Razorpay Payment &amp; Order ID</th>
                  </tr>
                </thead>
                <tbody>
                  {razorpayTeams.length === 0 ? (
                    <tr>
                      <td colSpan={6} style={{ textAlign: "center", color: "var(--eh-ink-muted)" }}>
                        No Razorpay team checkouts recorded yet.
                      </td>
                    </tr>
                  ) : (
                    razorpayTeams.map((t) => (
                      <tr key={t._id}>
                        <td style={{ fontSize: 12, whiteSpace: "nowrap" }}>{new Date(t.createdAt).toLocaleString()}</td>
                        <td>
                          <Link to={`/admin/records/registrations/${t._id}`} style={{ fontWeight: 700, color: "var(--eh-orange-dark)" }}>
                            {t.teamName}
                          </Link>
                          <div style={{ fontSize: 11.5, color: "var(--eh-ink-muted)" }}>
                            {t.leaderId?.name} ({t.leaderId?.email})
                          </div>
                        </td>
                        <td>
                          {t.eventId ? (
                            <Link to={`/admin/records/events/${t.eventId._id}`} style={{ color: "var(--eh-ink)" }}>
                              {t.eventId.title}
                            </Link>
                          ) : (
                            "—"
                          )}
                        </td>
                        <td className="mono">
                          <strong>₹{Number(t.amountPaid || 0)}</strong>
                          <div style={{ fontSize: 11, color: "var(--eh-ink-muted)" }}>
                            Fee: ₹{Number(t.platformFeeCharged || 0)}
                          </div>
                        </td>
                        <td>
                          <span className={`eh-badge ${t.paymentStatus === "verified" ? "eh-badge-success" : "eh-badge-warn"}`}>
                            {t.paymentStatus}
                          </span>
                        </td>
                        <td className="mono" style={{ fontSize: 11.5 }}>
                          <div>{t.transactionId || t.razorpayPaymentId || "—"}</div>
                          <div style={{ color: "var(--eh-ink-muted)" }}>{t.razorpayOrderId || ""}</div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  )
}
