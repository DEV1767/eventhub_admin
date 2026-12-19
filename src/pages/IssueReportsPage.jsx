import React, { useCallback, useEffect, useState } from "react"
import {
  AlertCircle,
  AlertOctagon,
  AlertTriangle,
  Bell,
  Bug,
  CheckCircle2,
  Clock,
  Info,
  RefreshCw,
  Search,
  ShieldAlert,
  UserCheck,
  X
} from "lucide-react"
import adminApi from "../api/adminApi"
import { useAdminAuth } from "../context/AdminAuthContext"
import ManualModeNotice from "../components/ManualModeNotice"

const SEVERITY_META = {
  critical: { label: "Critical", color: "#DC2626", bg: "#FEF2F2", border: "#FECACA", Icon: AlertOctagon },
  high: { label: "High", color: "#EA580C", bg: "#FFF7ED", border: "#FED7AA", Icon: AlertTriangle },
  medium: { label: "Medium", color: "#D97706", bg: "#FFFBEB", border: "#FDE68A", Icon: AlertCircle },
  low: { label: "Low", color: "#2563EB", bg: "#EFF6FF", border: "#BFDBFE", Icon: Info },
  informational: { label: "Informational", color: "#4B5563", bg: "#F3F4F6", border: "#E5E7EB", Icon: Info }
}

const STATUS_META = {
  open: { label: "Open", color: "#EA580C", bg: "#FFF7ED", border: "#FED7AA", Icon: AlertCircle },
  investigating: { label: "Investigating", color: "#2563EB", bg: "#EFF6FF", border: "#BFDBFE", Icon: Clock },
  resolved: { label: "Resolved", color: "#16A34A", bg: "#F0FDF4", border: "#BBF7D0", Icon: CheckCircle2 }
}

const CATEGORIES = [
  "Technical error",
  "Registration problem",
  "Payment problem",
  "AI chatbot problem",
  "Event information incorrect",
  "Login/authentication problem",
  "Other"
]

function SeverityBadge({ severity }) {
  const meta = SEVERITY_META[severity] || SEVERITY_META.medium
  const Icon = meta.Icon
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 5,
        padding: "2px 8px",
        borderRadius: 999,
        fontSize: 11.5,
        fontWeight: 700,
        color: meta.color,
        background: meta.bg,
        border: `1px solid ${meta.border}`
      }}
    >
      <Icon size={12} /> {meta.label}
    </span>
  )
}

function StatusBadge({ status }) {
  const meta = STATUS_META[status] || STATUS_META.open
  const Icon = meta.Icon
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 5,
        padding: "2px 8px",
        borderRadius: 999,
        fontSize: 11.5,
        fontWeight: 700,
        color: meta.color,
        background: meta.bg,
        border: `1px solid ${meta.border}`
      }}
    >
      <Icon size={12} /> {meta.label}
    </span>
  )
}

function LineChartSvg({ data = [], valueKey = "count", color = "#FF6B00", unit = "" }) {
  if (!data.length) return <div style={{ fontSize: 12.5, color: "var(--eh-ink-muted)" }}>No data in range.</div>
  const maxVal = Math.max(1, ...data.map((d) => Number(d[valueKey] || 0)))
  const w = 360
  const h = 110
  const pad = 16
  const pts = data.map((d, i) => {
    const x = data.length === 1 ? w / 2 : pad + (i / (data.length - 1)) * (w - pad * 2)
    const y = h - pad - ((Number(d[valueKey] || 0) / maxVal) * (h - pad * 2))
    return `${x.toFixed(1)},${y.toFixed(1)}`
  })
  return (
    <div>
      <svg viewBox={`0 0 ${w} ${h}`} style={{ width: "100%", height: 110 }}>
        <polyline fill="none" stroke={color} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" points={pts.join(" ")} />
        {data.map((d, i) => {
          const [cx, cy] = pts[i].split(",")
          return (
            <circle key={d._id || i} cx={cx} cy={cy} r="3.5" fill={color}>
              <title>{`${d._id}: ${Number(d[valueKey] || 0).toFixed(unit ? 1 : 0)}${unit}`}</title>
            </circle>
          )
        })}
      </svg>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 10.5, color: "var(--eh-ink-muted)" }}>
        <span>{data[0]?._id}</span>
        <span>Max: {Number(maxVal).toFixed(unit ? 1 : 0)}{unit}</span>
        <span>{data[data.length - 1]?._id}</span>
      </div>
    </div>
  )
}

export default function IssueReportsPage() {
  const { manualMode } = useAdminAuth()
  const [loading, setLoading] = useState(false)
  const [data, setData] = useState(null)
  const [analytics, setAnalytics] = useState(null)
  const [err, setErr] = useState("")
  const [msg, setMsg] = useState("")
  const [page, setPage] = useState(1)
  const [filters, setFilters] = useState({
    severity: "",
    category: "",
    status: "",
    from: "",
    to: "",
    q: ""
  })

  const [selectedId, setSelectedId] = useState(null)
  const [detail, setDetail] = useState(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [noteInput, setNoteInput] = useState("")
  const [savingUpdate, setSavingUpdate] = useState(false)

  const loadAll = useCallback(async () => {
    setLoading(true)
    setErr("")
    try {
      const params = { page, limit: 20 }
      if (filters.severity) params.severity = filters.severity
      if (filters.category) params.category = filters.category
      if (filters.status) params.status = filters.status
      if (filters.from) params.from = filters.from
      if (filters.to) params.to = filters.to
      if (filters.q.trim()) params.q = filters.q.trim()

      const analyticsParams = {}
      if (filters.from) analyticsParams.from = filters.from
      if (filters.to) analyticsParams.to = filters.to

      const [listRes, anaRes] = await Promise.all([
        adminApi.get("/issues", { params }),
        adminApi.get("/issues/analytics", { params: analyticsParams })
      ])
      setData(listRes.data?.data || null)
      setAnalytics(anaRes.data?.data || null)
    } catch (e) {
      setErr(e?.response?.data?.message || "Failed to load issue reports")
    } finally {
      setLoading(false)
    }
  }, [page, filters])

  useEffect(() => {
    if (!manualMode) loadAll()
  }, [loadAll, manualMode])

  useEffect(() => {
    const onRefresh = () => loadAll()
    window.addEventListener("admin:refresh", onRefresh)
    return () => window.removeEventListener("admin:refresh", onRefresh)
  }, [loadAll])

  const openDetail = async (id) => {
    setSelectedId(id)
    setDetailLoading(true)
    setNoteInput("")
    try {
      const res = await adminApi.get(`/issues/${id}`)
      setDetail(res.data?.data || null)
    } catch (e) {
      setErr(e?.response?.data?.message || "Failed to load issue detail")
    } finally {
      setDetailLoading(false)
    }
  }

  const handleUpdateIncident = async (patch) => {
    if (!selectedId) return
    setSavingUpdate(true)
    setMsg("")
    setErr("")
    try {
      const res = await adminApi.patch(`/issues/${selectedId}`, patch)
      const updated = res.data?.data?.incident
      if (updated) {
        setDetail((prev) => (prev ? { ...prev, incident: updated } : prev))
      }
      setNoteInput("")
      setMsg("Issue updated.")
      loadAll()
    } catch (e) {
      setErr(e?.response?.data?.message || "Failed to update issue")
    } finally {
      setSavingUpdate(false)
    }
  }

  const summary = data?.summary || {}
  const incidents = data?.incidents || []
  const admins = data?.admins || []
  const pagination = data?.pagination || { page: 1, totalPages: 1, total: 0 }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800, display: "flex", alignItems: "center", gap: 8 }}>
            <Bug size={20} style={{ color: "var(--eh-orange)" }} /> Issue Reports &amp; Monitoring
          </h1>
          <div style={{ fontSize: 12.5, color: "var(--eh-ink-muted)" }}>
            Grouped user reports, automatic frontend error captures, and resolution analytics
          </div>
        </div>
        <button type="button" className="eh-btn eh-btn-primary eh-btn-sm" onClick={loadAll} disabled={loading}>
          <RefreshCw size={14} /> Refresh
        </button>
      </div>

      {err && <div className="eh-alert eh-alert-danger">{err}</div>}
      {msg && <div className="eh-alert eh-alert-success">{msg}</div>}

      {/* Admin Notification Alerts */}
      {(summary.criticalOpen > 0 || summary.reopenedCritical > 0 || summary.staleHighOpen > 0) && (
        <div
          className="eh-card"
          style={{
            background: "#FEF2F2",
            borderColor: "#FECACA",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: 10
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10, color: "#991B1B", fontSize: 13, fontWeight: 700 }}>
            <Bell size={16} />
            <span>
              {summary.reopenedCritical > 0 && `${summary.reopenedCritical} resolved critical issue(s) reappeared · `}
              {summary.criticalOpen > 0 && `${summary.criticalOpen} critical issue(s) open · `}
              {summary.staleHighOpen > 0 && `${summary.staleHighOpen} high-priority issue(s) unresolved >24h`}
            </span>
          </div>
        </div>
      )}

      {loading && !data ? (
        <div className="eh-card">Loading issue reports...</div>
      ) : !data ? (
        <ManualModeNotice onFetch={loadAll} loading={loading} />
      ) : (
        <>
          {/* Summary Cards */}
          <div className="eh-grid eh-grid-3">
            <div className="eh-kpi">
              <div className="eh-kpi-label">Total Reports</div>
              <div className="eh-kpi-value">{summary.totalReports ?? 0}</div>
              <div className="eh-kpi-sub">Today: {summary.reportsToday ?? 0}</div>
            </div>
            <div className="eh-kpi" style={{ borderLeft: "4px solid #EA580C" }}>
              <div className="eh-kpi-label">Open Incidents</div>
              <div className="eh-kpi-value" style={{ color: "#EA580C" }}>{summary.openIncidents ?? 0}</div>
              <div className="eh-kpi-sub">High open: {summary.highOpen ?? 0}</div>
            </div>
            <div className="eh-kpi" style={{ borderLeft: "4px solid #DC2626" }}>
              <div className="eh-kpi-label">Critical Open</div>
              <div className="eh-kpi-value" style={{ color: "#DC2626" }}>{summary.criticalOpen ?? 0}</div>
              <div className="eh-kpi-sub">Resolved total: {summary.resolvedIncidents ?? 0}</div>
            </div>
          </div>

          {/* Analytics Grid */}
          {analytics && (
            <div className="eh-grid eh-grid-3">
              <div className="eh-card">
                <div className="eh-card-header"><strong style={{ fontSize: 13 }}>Reports Over Time</strong></div>
                <LineChartSvg data={analytics.overTime || []} valueKey="count" color="#FF6B00" />
              </div>

              <div className="eh-card">
                <div className="eh-card-header"><strong style={{ fontSize: 13 }}>By Severity &amp; Status</strong></div>
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  {(analytics.bySeverity || []).map((s) => {
                    const meta = SEVERITY_META[s._id] || SEVERITY_META.medium
                    return (
                      <div key={s._id} style={{ display: "flex", justifyContent: "space-between", fontSize: 12 }}>
                        <span style={{ color: meta.color, fontWeight: 700 }}>{meta.label}</span>
                        <span style={{ fontFamily: "monospace" }}>{s.count} groups ({s.occurrences} hits)</span>
                      </div>
                    )
                  })}
                  <div style={{ borderTop: "1px solid var(--eh-border-soft)", paddingTop: 6, marginTop: 4, display: "flex", gap: 8, flexWrap: "wrap" }}>
                    {(analytics.openVsResolved || []).map((st) => (
                      <StatusBadge key={st._id} status={st._id} />
                    ))}
                    {(analytics.openVsResolved || []).map((st) => (
                      <span key={`cnt-${st._id}`} style={{ fontSize: 11.5, color: "var(--eh-ink-muted)" }}>
                        {st._id}: {st.count}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              <div className="eh-card">
                <div className="eh-card-header"><strong style={{ fontSize: 13 }}>Resolution Time Trend (Hrs)</strong></div>
                <LineChartSvg data={analytics.resolutionTrend || []} valueKey="avgHours" color="#16A34A" unit="h" />
              </div>

              <div className="eh-card">
                <div className="eh-card-header"><strong style={{ fontSize: 13 }}>Reports by Category</strong></div>
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  {(analytics.byCategory || []).slice(0, 6).map((c) => (
                    <div key={c._id} style={{ display: "flex", justifyContent: "space-between", fontSize: 12 }}>
                      <span>{c._id}</span>
                      <strong style={{ fontFamily: "monospace" }}>{c.occurrences}</strong>
                    </div>
                  ))}
                </div>
              </div>

              <div className="eh-card" style={{ gridColumn: "span 2" }}>
                <div className="eh-card-header"><strong style={{ fontSize: 13 }}>Most Frequent Errors</strong></div>
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  {(analytics.topErrors || []).slice(0, 5).map((e) => (
                    <div key={e._id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, fontSize: 12 }}>
                      <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        <SeverityBadge severity={e.severity} /> <strong style={{ marginLeft: 6 }}>{e.title}</strong>
                      </span>
                      <span style={{ fontFamily: "monospace", flexShrink: 0 }}>
                        {e.occurrenceCount} hits · {e.affectedUserCount} users
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Filters */}
          <div className="eh-card" style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 6, flex: "1 1 200px" }}>
              <Search size={14} style={{ color: "var(--eh-ink-muted)" }} />
              <input
                type="text"
                className="eh-input"
                placeholder="Search ID, title, error, endpoint..."
                value={filters.q}
                onChange={(e) => {
                  setPage(1)
                  setFilters((f) => ({ ...f, q: e.target.value }))
                }}
              />
            </div>
            <select
              className="eh-input"
              style={{ width: "auto" }}
              value={filters.severity}
              onChange={(e) => {
                setPage(1)
                setFilters((f) => ({ ...f, severity: e.target.value }))
              }}
            >
              <option value="">All Severities</option>
              {Object.entries(SEVERITY_META).map(([k, v]) => (
                <option key={k} value={k}>{v.label}</option>
              ))}
            </select>
            <select
              className="eh-input"
              style={{ width: "auto" }}
              value={filters.category}
              onChange={(e) => {
                setPage(1)
                setFilters((f) => ({ ...f, category: e.target.value }))
              }}
            >
              <option value="">All Categories</option>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <select
              className="eh-input"
              style={{ width: "auto" }}
              value={filters.status}
              onChange={(e) => {
                setPage(1)
                setFilters((f) => ({ ...f, status: e.target.value }))
              }}
            >
              <option value="">All Statuses</option>
              {Object.entries(STATUS_META).map(([k, v]) => (
                <option key={k} value={k}>{v.label}</option>
              ))}
            </select>
            <input
              type="date"
              className="eh-input"
              style={{ width: "auto" }}
              value={filters.from}
              onChange={(e) => {
                setPage(1)
                setFilters((f) => ({ ...f, from: e.target.value }))
              }}
            />
            <input
              type="date"
              className="eh-input"
              style={{ width: "auto" }}
              value={filters.to}
              onChange={(e) => {
                setPage(1)
                setFilters((f) => ({ ...f, to: e.target.value }))
              }}
            />
          </div>

          {/* Issue Table */}
          <div className="eh-card" style={{ overflowX: "auto" }}>
            <table className="eh-table" style={{ width: "100%", borderCollapse: "collapse", fontSize: 12.5 }}>
              <thead>
                <tr style={{ textAlign: "left", borderBottom: "1px solid var(--eh-border-soft)" }}>
                  <th style={{ padding: "8px 6px" }}>Report ID</th>
                  <th style={{ padding: "8px 6px" }}>Issue</th>
                  <th style={{ padding: "8px 6px" }}>Category</th>
                  <th style={{ padding: "8px 6px" }}>Severity</th>
                  <th style={{ padding: "8px 6px" }}>Hits / Users</th>
                  <th style={{ padding: "8px 6px" }}>Reported By</th>
                  <th style={{ padding: "8px 6px" }}>Last Seen</th>
                  <th style={{ padding: "8px 6px" }}>Status</th>
                  <th style={{ padding: "8px 6px" }}>Assigned</th>
                </tr>
              </thead>
              <tbody>
                {incidents.length === 0 ? (
                  <tr>
                    <td colSpan={9} style={{ padding: 18, textAlign: "center", color: "var(--eh-ink-muted)" }}>
                      No matching issue reports.
                    </td>
                  </tr>
                ) : (
                  incidents.map((inc) => (
                    <tr
                      key={inc._id}
                      onClick={() => openDetail(inc._id)}
                      style={{ borderBottom: "1px solid var(--eh-border-soft)", cursor: "pointer" }}
                    >
                      <td style={{ padding: "8px 6px", fontFamily: "monospace", fontWeight: 700 }}>{inc.primaryReportId}</td>
                      <td style={{ padding: "8px 6px", maxWidth: 260 }}>
                        <div style={{ fontWeight: 700, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          {inc.title}
                        </div>
                        {inc.sampleError?.apiEndpoint && (
                          <div style={{ fontSize: 11, color: "var(--eh-ink-muted)", fontFamily: "monospace" }}>
                            {inc.sampleError.apiEndpoint} {inc.sampleError.httpStatus ? `(${inc.sampleError.httpStatus})` : ""}
                          </div>
                        )}
                      </td>
                      <td style={{ padding: "8px 6px" }}>{inc.category}</td>
                      <td style={{ padding: "8px 6px" }}><SeverityBadge severity={inc.severity} /></td>
                      <td style={{ padding: "8px 6px", fontFamily: "monospace" }}>
                        {inc.occurrenceCount} / {inc.affectedUserCount}
                      </td>
                      <td style={{ padding: "8px 6px" }}>
                        {inc.latestReportObjectId?.reporterName || inc.latestReportObjectId?.reporterEmail || "Anonymous"}
                      </td>
                      <td style={{ padding: "8px 6px", fontSize: 11.5, color: "var(--eh-ink-muted)" }}>
                        {new Date(inc.lastOccurrence).toLocaleString()}
                      </td>
                      <td style={{ padding: "8px 6px" }}><StatusBadge status={inc.status} /></td>
                      <td style={{ padding: "8px 6px" }}>{inc.assignedAdminName || "Unassigned"}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>

            {pagination.totalPages > 1 && (
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 12 }}>
                <span style={{ fontSize: 12, color: "var(--eh-ink-muted)" }}>
                  Page {pagination.page} of {pagination.totalPages} ({pagination.total} groups)
                </span>
                <div style={{ display: "flex", gap: 6 }}>
                  <button
                    type="button"
                    className="eh-btn eh-btn-secondary eh-btn-sm"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    Prev
                  </button>
                  <button
                    type="button"
                    className="eh-btn eh-btn-secondary eh-btn-sm"
                    disabled={page >= pagination.totalPages}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </div>
        </>
      )}

      {/* Detail Modal */}
      {selectedId && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 100,
            background: "rgba(15,23,42,0.55)",
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            padding: 16
          }}
        >
          <div className="eh-card" style={{ width: "100%", maxWidth: 820, maxHeight: "90vh", overflowY: "auto", padding: 20 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <strong style={{ fontFamily: "monospace" }}>{detail?.incident?.primaryReportId || "Loading..."}</strong>
                {detail?.incident && <SeverityBadge severity={detail.incident.severity} />}
                {detail?.incident && <StatusBadge status={detail.incident.status} />}
              </div>
              <button
                type="button"
                className="eh-btn eh-btn-secondary eh-btn-sm"
                onClick={() => {
                  setSelectedId(null)
                  setDetail(null)
                }}
              >
                <X size={14} /> Close
              </button>
            </div>

            {detailLoading || !detail?.incident ? (
              <div>Loading detail...</div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                <div>
                  <h2 style={{ margin: 0, fontSize: 17 }}>{detail.incident.title}</h2>
                  <div style={{ fontSize: 12, color: "var(--eh-ink-muted)", marginTop: 4 }}>
                    Category: {detail.incident.category} · Occurrences: {detail.incident.occurrenceCount} · Affected users: {detail.incident.affectedUserCount} · First seen: {new Date(detail.incident.firstOccurrence).toLocaleString()}
                  </div>
                </div>

                {/* Admin Actions */}
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap", padding: 12, background: "var(--eh-bg-subtle)", borderRadius: 10 }}>
                  <select
                    className="eh-input"
                    style={{ width: "auto" }}
                    disabled={savingUpdate}
                    value={detail.incident.severity}
                    onChange={(e) => handleUpdateIncident({ severity: e.target.value })}
                  >
                    {Object.entries(SEVERITY_META).map(([k, v]) => (
                      <option key={k} value={k}>Severity: {v.label}</option>
                    ))}
                  </select>

                  <select
                    className="eh-input"
                    style={{ width: "auto" }}
                    disabled={savingUpdate}
                    value={detail.incident.assignedAdminId || ""}
                    onChange={(e) => handleUpdateIncident({ assignedAdminId: e.target.value })}
                  >
                    <option value="">Assign Admin: Unassigned</option>
                    {admins.map((a) => (
                      <option key={a._id} value={a._id}>{a.name || a.email}</option>
                    ))}
                  </select>

                  {detail.incident.status !== "investigating" && (
                    <button
                      type="button"
                      className="eh-btn eh-btn-secondary eh-btn-sm"
                      disabled={savingUpdate}
                      onClick={() => handleUpdateIncident({ status: "investigating" })}
                    >
                      Mark Investigating
                    </button>
                  )}
                  {detail.incident.status !== "resolved" ? (
                    <button
                      type="button"
                      className="eh-btn eh-btn-primary eh-btn-sm"
                      disabled={savingUpdate}
                      onClick={() => handleUpdateIncident({ status: "resolved" })}
                    >
                      Mark Resolved
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="eh-btn eh-btn-danger eh-btn-sm"
                      disabled={savingUpdate}
                      onClick={() => handleUpdateIncident({ status: "open" })}
                    >
                      Reopen Issue
                    </button>
                  )}
                </div>

                {/* Latest Report Technical Details */}
                {detail.relatedReports?.[0] && (
                  <div style={{ padding: 12, borderRadius: 10, border: "1px solid var(--eh-border-soft)", fontSize: 12.5, display: "grid", gap: 6 }}>
                    <strong>Latest Report Context ({detail.relatedReports[0].reportId})</strong>
                    <div><strong>Description:</strong> {detail.relatedReports[0].description}</div>
                    {detail.relatedReports[0].expectedBehaviour && (
                      <div><strong>Expected:</strong> {detail.relatedReports[0].expectedBehaviour}</div>
                    )}
                    {detail.relatedReports[0].actualBehaviour && (
                      <div><strong>Actual:</strong> {detail.relatedReports[0].actualBehaviour}</div>
                    )}
                    <div><strong>Page / Route:</strong> {detail.relatedReports[0].pageUrl || detail.relatedReports[0].route || "—"}</div>
                    <div><strong>Browser / Device:</strong> {detail.relatedReports[0].deviceInfo} · {detail.relatedReports[0].browserInfo}</div>
                    <div><strong>Reporter:</strong> {detail.relatedReports[0].reporterName || "Anonymous"} ({detail.relatedReports[0].reporterEmail || detail.relatedReports[0].reporterRole})</div>
                    <div><strong>API / Request ID:</strong> {detail.relatedReports[0].apiEndpoint || "—"} {detail.relatedReports[0].httpStatus ? `(${detail.relatedReports[0].httpStatus})` : ""} · ReqID: {detail.relatedReports[0].requestId || "—"}</div>
                    {detail.relatedReports[0].errorMessage && (
                      <div style={{ color: "#DC2626", fontFamily: "monospace" }}>{detail.relatedReports[0].errorMessage}</div>
                    )}
                    {detail.relatedReports[0].stackTrace && (
                      <pre style={{ margin: 0, padding: 8, background: "#0F172A", color: "#E2E8F0", borderRadius: 8, overflowX: "auto", fontSize: 11 }}>
                        {detail.relatedReports[0].stackTrace}
                      </pre>
                    )}
                    {detail.relatedReports[0].screenshotUrl && (
                      <div>
                        <strong>Screenshot:</strong>
                        <div style={{ marginTop: 6 }}>
                          <a href={detail.relatedReports[0].screenshotUrl} target="_blank" rel="noreferrer">
                            <img src={detail.relatedReports[0].screenshotUrl} alt="Issue screenshot" style={{ maxHeight: 220, borderRadius: 8, border: "1px solid var(--eh-border-soft)" }} />
                          </a>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Internal Notes */}
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  <strong style={{ fontSize: 13 }}>Internal Notes</strong>
                  <div style={{ display: "flex", gap: 8 }}>
                    <input
                      type="text"
                      className="eh-input"
                      placeholder="Add internal investigation note..."
                      value={noteInput}
                      onChange={(e) => setNoteInput(e.target.value)}
                    />
                    <button
                      type="button"
                      className="eh-btn eh-btn-primary eh-btn-sm"
                      disabled={savingUpdate || !noteInput.trim()}
                      onClick={() => handleUpdateIncident({ note: noteInput.trim() })}
                    >
                      Add Note
                    </button>
                  </div>
                  {(detail.incident.internalNotes || []).map((n) => (
                    <div key={n._id} style={{ fontSize: 12, padding: 8, borderRadius: 8, background: "var(--eh-bg-subtle)" }}>
                      <strong>{n.adminName}:</strong> {n.note} <span style={{ color: "var(--eh-ink-muted)" }}>({new Date(n.createdAt).toLocaleString()})</span>
                    </div>
                  ))}
                </div>

                {/* Audit History */}
                <div>
                  <strong style={{ fontSize: 13 }}>Audit History</strong>
                  <div style={{ marginTop: 6, display: "flex", flexDirection: "column", gap: 4 }}>
                    {(detail.incident.auditHistory || []).slice().reverse().map((a, idx) => (
                      <div key={a._id || idx} style={{ fontSize: 11.5, color: "var(--eh-ink-muted)" }}>
                        {new Date(a.createdAt).toLocaleString()} · <strong>{a.adminName}</strong> · {a.action} {a.fromValue ? `${a.fromValue} → ${a.toValue}` : a.toValue || a.note}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
