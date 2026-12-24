import React, { useEffect, useState } from "react"
import { NavLink, Outlet, useNavigate } from "react-router-dom"
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Bot,
  Bug,
  Calendar,
  CreditCard,
  FileText,
  Hand,
  History,
  Loader2,
  LogOut,
  Mail,
  Menu,
  PhoneCall,
  Radio,
  RefreshCw,
  Search,
  Server,
  Shield,
  Trash2,
  UserCheck,
  Users,
  Wallet,
  X,
  Zap
} from "lucide-react"
import { useAdminAuth } from "../context/AdminAuthContext"
import adminApi, { subscribePendingRequests } from "../api/adminApi"

export default function AdminLayout() {
  const { admin, logout, manualMode, toggleManualMode } = useAdminAuth()
  const navigate = useNavigate()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [traceId, setTraceId] = useState("")
  const [searchQ, setSearchQ] = useState("")
  const [searchResults, setSearchResults] = useState(null)
  const [searching, setSearching] = useState(false)
  const [refreshingCache, setRefreshingCache] = useState(false)
  const [pendingState, setPendingState] = useState({ total: 0, mutating: 0 })

  useEffect(() => {
    return subscribePendingRequests(setPendingState)
  }, [])

  const handleSyncRefresh = async () => {
    setRefreshingCache(true)
    try {
      await adminApi.post("/cache/refresh")
    } catch {
      // Even if flush fails, trigger view reload so operator sees latest state/error
    } finally {
      window.dispatchEvent(new Event("admin:refresh"))
      setRefreshingCache(false)
    }
  }

  const handleTraceSubmit = (e) => {
    e.preventDefault()
    const clean = traceId.trim()
    if (!clean) return
    navigate(`/admin/trace/${encodeURIComponent(clean)}`, { state: { manualTrigger: true } })
    setTraceId("")
  }

  const handleGlobalSearch = async (e) => {
    e.preventDefault()
    const clean = searchQ.trim()
    if (!clean) {
      setSearchResults(null)
      return
    }
    setSearching(true)
    try {
      const res = await adminApi.get("/search", { params: { q: clean } })
      setSearchResults(res.data?.data || null)
    } catch {
      setSearchResults(null)
    } finally {
      setSearching(false)
    }
  }

  const handleLogout = async () => {
    await logout()
    navigate("/admin/login", { replace: true })
  }

  const navLinkClass = ({ isActive }) => `eh-nav-link ${isActive ? "active" : ""}`

  return (
    <div className="eh-shell">
      {pendingState.total > 0 && <div className="eh-top-progress" aria-label="Loading" />}
      {pendingState.mutating > 0 && (
        <div className="eh-processing-pill" role="status" aria-live="polite">
          <Loader2 size={15} className="eh-spin" />
          Processing request...
        </div>
      )}
      <aside className={`eh-sidebar ${sidebarOpen ? "open" : ""}`}>
        <div className="eh-brand-header">
          <div className="eh-brand-logo">EH</div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontWeight: 800, fontSize: 17, letterSpacing: "-0.02em", lineHeight: 1.1 }}>
              EventHub
            </div>
            <div style={{ fontSize: 10.5, fontWeight: 700, opacity: 0.9, letterSpacing: "0.06em", marginTop: 2 }}>
              ADMIN CONTROL CENTER
            </div>
          </div>
          <button
            type="button"
            className="eh-mobile-only"
            onClick={() => setSidebarOpen(false)}
            style={{ background: "transparent", border: "none", color: "#fff", cursor: "pointer" }}
          >
            <X size={20} />
          </button>
        </div>

        <nav className="eh-nav" onClick={() => setSidebarOpen(false)}>
          <div className="eh-nav-section">Monitoring & Ops</div>
          <NavLink to="/admin/overview" className={navLinkClass}>
            <BarChart3 size={17} /> Overview
          </NavLink>
          <NavLink to="/admin/ops" className={navLinkClass}>
            <Radio size={17} /> Live Ops
          </NavLink>
          <NavLink to="/admin/server-load" className={navLinkClass}>
            <Server size={17} /> Server Load
          </NavLink>
          <NavLink to="/admin/endpoints" className={navLinkClass}>
            <Activity size={17} /> Endpoints
          </NavLink>
          <NavLink to="/admin/error-groups" className={navLinkClass}>
            <AlertTriangle size={17} /> Error Groups
          </NavLink>
          <NavLink to="/admin/issues" className={navLinkClass}>
            <Bug size={17} /> Issue Reports
          </NavLink>
          <NavLink to="/admin/trace" className={navLinkClass}>
            <Activity size={17} /> Request Trace
          </NavLink>
          <NavLink to="/admin/logs" className={navLinkClass}>
            <FileText size={17} /> App Logs
          </NavLink>
          <NavLink to="/admin/admin-logs" className={navLinkClass}>
            <Shield size={17} /> Admin Logs
          </NavLink>
          <NavLink to="/admin/emails" className={navLinkClass}>
            <Mail size={17} /> Emails
          </NavLink>
          <NavLink to="/admin/ai-logs" className={navLinkClass}>
            <Bot size={17} /> AI &amp; RAG Queries
          </NavLink>
          <NavLink to="/admin/wallet-monitor" className={navLinkClass}>
            <Wallet size={17} /> Wallet &amp; Razorpay
          </NavLink>
          <NavLink to="/admin/inquiries" className={navLinkClass}>
            <PhoneCall size={17} /> Call Bookings &amp; Contact
          </NavLink>
          <NavLink to="/admin/audit" className={navLinkClass}>
            <History size={17} /> Audit Trail
          </NavLink>

          <div className="eh-nav-section">Management</div>
          <NavLink to="/admin/manage/events" className={navLinkClass}>
            <Calendar size={17} /> Events
          </NavLink>
          <NavLink to="/admin/manage/users" className={navLinkClass}>
            <Users size={17} /> Users
          </NavLink>
          <NavLink to="/admin/manage/registrations" className={navLinkClass}>
            <UserCheck size={17} /> Registrations
          </NavLink>
          <NavLink to="/admin/manage/expenses" className={navLinkClass}>
            <CreditCard size={17} /> Expenses
          </NavLink>
          <NavLink to="/admin/trash" className={navLinkClass}>
            <Trash2 size={17} /> Trash
          </NavLink>
        </nav>

        <div style={{ padding: 14, borderTop: "1px solid var(--eh-border-soft)", background: "var(--eh-bg-subtle)" }}>
          <div style={{ fontSize: 12.5, fontWeight: 700, color: "var(--eh-ink)" }}>{admin?.name || "Admin"}</div>
          <div style={{ fontSize: 11.5, color: "var(--eh-ink-muted)", marginBottom: 10 }}>{admin?.email}</div>
          <button type="button" className="eh-btn eh-btn-secondary eh-btn-sm" style={{ width: "100%" }} onClick={handleLogout}>
            <LogOut size={14} /> Sign Out
          </button>
        </div>
      </aside>

      <div className="eh-main">
        <header className="eh-topbar">
          <div className="eh-topbar-search">
            <button
              type="button"
              className="eh-btn eh-btn-secondary eh-btn-sm eh-mobile-only"
              onClick={() => setSidebarOpen(true)}
            >
              <Menu size={16} />
            </button>

            <form onSubmit={handleGlobalSearch} style={{ display: "flex", gap: 6, flex: 1, minWidth: 0, maxWidth: 380 }}>
              <input
                className="eh-input"
                placeholder="Search events, users, UTR, teams..."
                value={searchQ}
                onChange={(e) => {
                  setSearchQ(e.target.value)
                  if (!e.target.value.trim()) setSearchResults(null)
                }}
              />
              <button type="submit" className="eh-btn eh-btn-secondary eh-btn-sm" disabled={searching}>
                <Search size={14} />
              </button>
            </form>

            {searchResults && (
              <div
                style={{
                  position: "absolute",
                  top: "108%",
                  left: 0,
                  width: "100%",
                  maxWidth: 460,
                  background: "#fff",
                  border: "1px solid var(--eh-border)",
                  borderRadius: 14,
                  boxShadow: "var(--eh-shadow)",
                  padding: 12,
                  zIndex: 60,
                  maxHeight: 360,
                  overflowY: "auto"
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
                  <strong style={{ fontSize: 12.5 }}>Search Results</strong>
                  <button
                    type="button"
                    className="eh-btn eh-btn-secondary eh-btn-sm"
                    onClick={() => setSearchResults(null)}
                  >
                    Close
                  </button>
                </div>
                {["events", "users", "registrations", "expenses"].map((bucket) => {
                  const list = searchResults[bucket] || []
                  if (list.length === 0) return null
                  return (
                    <div key={bucket} style={{ marginBottom: 10 }}>
                      <div style={{ fontSize: 11, fontWeight: 800, textTransform: "uppercase", color: "var(--eh-orange-dark)", marginBottom: 4 }}>
                        {bucket}
                      </div>
                      {list.map((item) => (
                        <div
                          key={item._id}
                          onClick={() => {
                            setSearchResults(null)
                            navigate(`/admin/records/${bucket}/${item._id}`)
                          }}
                          style={{
                            padding: "6px 8px",
                            borderRadius: 8,
                            cursor: "pointer",
                            fontSize: 12.5,
                            borderBottom: "1px solid var(--eh-border-soft)"
                          }}
                        >
                          <strong>{item.title || item.name || item.teamName}</strong>{" "}
                          <span style={{ color: "var(--eh-ink-muted)" }}>
                            {item.email || item.transactionId || item.collegename || ""}
                          </span>
                        </div>
                      ))}
                    </div>
                  )
                })}
                {["events", "users", "registrations", "expenses"].every((k) => !(searchResults[k] || []).length) && (
                  <div style={{ fontSize: 12.5, color: "var(--eh-ink-muted)" }}>No matching records found.</div>
                )}
              </div>
            )}
          </div>

          <div className="eh-topbar-actions">
            <button
              type="button"
              className={`eh-btn eh-btn-sm ${manualMode ? "eh-btn-primary" : "eh-btn-secondary"}`}
              onClick={toggleManualMode}
              title={
                manualMode
                  ? "On-Demand Mode ON: pages only request backend when you click Load/Refresh"
                  : "Auto Load ON: pages fetch automatically when opened"
              }
            >
              {manualMode ? <Hand size={14} /> : <Zap size={14} />}
              {manualMode ? "Manual Mode" : "Auto Load"}
            </button>

            <button
              type="button"
              className="eh-btn eh-btn-secondary eh-btn-sm"
              onClick={handleSyncRefresh}
              disabled={refreshingCache}
              title="Flush Redis log buffer, clear admin cache & reload current view"
            >
              <RefreshCw size={14} className={refreshingCache ? "eh-spin" : ""} />
              {refreshingCache ? "Syncing..." : "Sync & Refresh"}
            </button>

            <form onSubmit={handleTraceSubmit} className="eh-trace-form">
              <input
                className="eh-input mono eh-trace-input"
                placeholder="Trace by requestId..."
                value={traceId}
                onChange={(e) => setTraceId(e.target.value)}
              />
              <button type="submit" className="eh-btn eh-btn-primary eh-btn-sm">
                Trace
              </button>
            </form>
          </div>
        </header>

        <main className="eh-content">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
