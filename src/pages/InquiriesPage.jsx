import React, { useCallback, useEffect, useState } from "react"
import { Calendar, PhoneCall, RefreshCw, Search, Trash2 } from "lucide-react"
import adminApi from "../api/adminApi"
import { useAdminAuth } from "../context/AdminAuthContext"
import ManualModeNotice from "../components/ManualModeNotice"

const STATUS_BADGE = {
  new: "eh-badge-orange",
  contacted: "eh-badge-warn",
  scheduled: "eh-badge-success",
  completed: "eh-badge-success",
  archived: "eh-badge-muted"
}

const TYPE_LABEL = {
  book_call: "Book a Call",
  custom_event: "Build Custom Event",
  contact: "Contact Us"
}

export default function InquiriesPage({ defaultTypeFilter = "all" }) {
  const { manualMode } = useAdminAuth()
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [msg, setMsg] = useState("")

  const [q, setQ] = useState("")
  const [statusFilter, setStatusFilter] = useState("all")
  const [typeFilter, setTypeFilter] = useState(defaultTypeFilter)

  useEffect(() => {
    setTypeFilter(defaultTypeFilter)
  }, [defaultTypeFilter])

  const [editingItem, setEditingItem] = useState(null)
  const [editStatus, setEditStatus] = useState("new")
  const [editNotes, setEditNotes] = useState("")
  const [saving, setSaving] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError("")
    try {
      const res = await adminApi.get("/inquiries", {
        params: {
          ...(q.trim() ? { q: q.trim() } : {}),
          status: statusFilter,
          requestType: typeFilter,
          limit: 120
        }
      })
      setData(res.data?.data || null)
    } catch (err) {
      setError(err?.response?.data?.message || "Failed to load inquiries and call bookings")
    } finally {
      setLoading(false)
    }
  }, [q, statusFilter, typeFilter])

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

  const openEdit = (item) => {
    setEditingItem(item)
    setEditStatus(item.status || "new")
    setEditNotes(item.adminNotes || "")
    setError("")
    setMsg("")
  }

  const handleSaveUpdate = async (e) => {
    e.preventDefault()
    if (!editingItem) return
    setSaving(true)
    setError("")
    setMsg("")
    try {
      await adminApi.patch(`/inquiries/${editingItem._id}`, {
        status: editStatus,
        adminNotes: editNotes.trim()
      })
      setMsg("Inquiry updated successfully.")
      setEditingItem(null)
      await load()
    } catch (err) {
      setError(err?.response?.data?.message || "Failed to update inquiry")
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (item) => {
    if (!window.confirm(`Delete inquiry from ${item.name} (${item.email})?`)) return
    setError("")
    setMsg("")
    try {
      await adminApi.delete(`/inquiries/${item._id}`)
      setMsg("Inquiry deleted.")
      await load()
    } catch (err) {
      setError(err?.response?.data?.message || "Failed to delete inquiry")
    }
  }

  const summary = data?.summary || {}
  const byStatus = summary.byStatus || {}
  const byType = summary.byType || {}
  const inquiries = data?.inquiries || []

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800, display: "flex", alignItems: "center", gap: 8 }}>
            <PhoneCall size={21} style={{ color: "var(--eh-orange)" }} />
            Call Bookings &amp; Contact Inquiries
          </h1>
          <div style={{ fontSize: 12.5, color: "var(--eh-ink-muted)", marginTop: 2 }}>
            Review Build Your Custom Event requests, scheduled callbacks, and Contact Us messages from faculty and students.
          </div>
        </div>

        <button type="button" className="eh-btn eh-btn-primary eh-btn-sm" onClick={load}>
          <RefreshCw size={14} /> Refresh
        </button>
      </div>

      {error && <div className="eh-alert eh-alert-danger">{error}</div>}
      {msg && <div className="eh-alert eh-alert-success">{msg}</div>}

      {loading && !data ? (
        <div className="eh-card">Loading call bookings &amp; inquiries...</div>
      ) : !data ? (
        <ManualModeNotice onFetch={load} loading={loading} />
      ) : (
        <>
          <div className="eh-grid eh-grid-4">
            <div className="eh-kpi">
              <div className="eh-kpi-label">Total Submissions</div>
              <div className="eh-kpi-value">{summary.total || 0}</div>
              <div className="eh-kpi-sub">{byStatus.new || 0} new awaiting response</div>
            </div>
            <div className="eh-kpi">
              <div className="eh-kpi-label">Custom Event Requests</div>
              <div className="eh-kpi-value">{byType.custom_event || 0}</div>
              <div className="eh-kpi-sub">Build Custom Event calls</div>
            </div>
            <div className="eh-kpi">
              <div className="eh-kpi-label">Call Bookings</div>
              <div className="eh-kpi-value">{byType.book_call || 0}</div>
              <div className="eh-kpi-sub">{byStatus.scheduled || 0} scheduled</div>
            </div>
            <div className="eh-kpi">
              <div className="eh-kpi-label">Contact Messages</div>
              <div className="eh-kpi-value">{byType.contact || 0}</div>
              <div className="eh-kpi-sub">{byStatus.completed || 0} resolved</div>
            </div>
          </div>

          <div className="eh-card" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
            <form
              onSubmit={(e) => {
                e.preventDefault()
                load()
              }}
              style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", width: "100%" }}
            >
              <div style={{ position: "relative", flex: "1 1 220px" }}>
                <Search size={14} style={{ position: "absolute", left: 10, top: 10, color: "var(--eh-ink-muted)" }} />
                <input
                  className="eh-input"
                  style={{ paddingLeft: 30, width: "100%" }}
                  placeholder="Search name, email, phone, college, topic..."
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                />
              </div>

              <select className="eh-select" style={{ width: 170 }} value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
                <option value="all">All Request Types</option>
                <option value="custom_event">Build Custom Event</option>
                <option value="book_call">Book a Call</option>
                <option value="contact">Contact Us</option>
              </select>

              <select className="eh-select" style={{ width: 145 }} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                <option value="all">All Statuses</option>
                <option value="new">New</option>
                <option value="contacted">Contacted</option>
                <option value="scheduled">Scheduled</option>
                <option value="completed">Completed</option>
                <option value="archived">Archived</option>
              </select>

              <button type="submit" className="eh-btn eh-btn-secondary eh-btn-sm">
                Filter
              </button>
            </form>
          </div>

          {editingItem && (
            <div className="eh-card" style={{ borderColor: "var(--eh-orange)" }}>
              <div className="eh-card-header" style={{ marginBottom: 10 }}>
                <h2 className="eh-card-title">
                  Update Inquiry — {editingItem.name} ({editingItem.email})
                </h2>
                <span className="eh-badge eh-badge-orange">
                  {TYPE_LABEL[editingItem.requestType] || editingItem.requestType}
                </span>
              </div>
              <form onSubmit={handleSaveUpdate} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 10, alignItems: "end" }}>
                <div>
                  <label style={{ display: "block", fontSize: 11.5, fontWeight: 700, marginBottom: 4 }}>Status</label>
                  <select className="eh-select" value={editStatus} onChange={(e) => setEditStatus(e.target.value)}>
                    <option value="new">New</option>
                    <option value="contacted">Contacted</option>
                    <option value="scheduled">Scheduled</option>
                    <option value="completed">Completed</option>
                    <option value="archived">Archived</option>
                  </select>
                </div>
                <div style={{ gridColumn: "span 2" }}>
                  <label style={{ display: "block", fontSize: 11.5, fontWeight: 700, marginBottom: 4 }}>Admin Notes</label>
                  <input
                    type="text"
                    className="eh-input"
                    placeholder="e.g. Called organizer at 3pm, demo link sent..."
                    value={editNotes}
                    onChange={(e) => setEditNotes(e.target.value)}
                  />
                </div>
                <div style={{ display: "flex", gap: 8 }}>
                  <button type="submit" disabled={saving} className="eh-btn eh-btn-primary eh-btn-sm">
                    {saving ? "Saving..." : "Save"}
                  </button>
                  <button type="button" className="eh-btn eh-btn-secondary eh-btn-sm" onClick={() => setEditingItem(null)}>
                    Cancel
                  </button>
                </div>
              </form>
            </div>
          )}

          <div className="eh-card" style={{ overflowX: "auto" }}>
            <table className="eh-table">
              <thead>
                <tr>
                  <th>Submitted</th>
                  <th>Type</th>
                  <th>Requester &amp; College</th>
                  <th>Call Schedule / Details</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {inquiries.length === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ textAlign: "center", color: "var(--eh-ink-muted)" }}>
                      No call bookings or contact inquiries found yet.
                    </td>
                  </tr>
                ) : (
                  inquiries.map((item) => (
                    <tr key={item._id}>
                      <td style={{ fontSize: 12, whiteSpace: "nowrap" }}>
                        {new Date(item.createdAt).toLocaleString()}
                        <div style={{ fontSize: 11, color: "var(--eh-ink-muted)" }}>{item.sourcePage || "website"}</div>
                      </td>
                      <td>
                        <span className={`eh-badge ${item.requestType === "custom_event" ? "eh-badge-orange" : item.requestType === "book_call" ? "eh-badge-success" : "eh-badge-muted"}`}>
                          {TYPE_LABEL[item.requestType] || item.requestType}
                        </span>
                      </td>
                      <td>
                        <div style={{ fontWeight: 700 }}>{item.name}</div>
                        <div style={{ fontSize: 12, color: "var(--eh-ink-muted)" }}>{item.email}</div>
                        {item.phone && <div className="mono" style={{ fontSize: 12 }}>{item.phone}</div>}
                        {item.collegeName && <div style={{ fontSize: 11.5, color: "var(--eh-ink-muted)", marginTop: 2 }}>{item.collegeName}</div>}
                      </td>
                      <td style={{ fontSize: 12, maxWidth: 320 }}>
                        {item.preferredDate && (
                          <div style={{ display: "flex", alignItems: "center", gap: 4, fontWeight: 700 }}>
                            <Calendar size={12} style={{ color: "var(--eh-orange)" }} />
                            <span>{item.preferredDate} · {item.timeSlot || "Flexible"}</span>
                          </div>
                        )}
                        {item.expectedTeams && (
                          <div style={{ fontSize: 11.5, color: "var(--eh-ink-muted)" }}>Scale: {item.expectedTeams}</div>
                        )}
                        {item.topic && <div style={{ fontWeight: 600, marginTop: 2 }}>{item.topic}</div>}
                        {item.message && (
                          <div style={{ color: "var(--eh-ink-muted)", marginTop: 2, whiteSpace: "pre-wrap" }}>
                            {item.message}
                          </div>
                        )}
                        {item.adminNotes && (
                          <div style={{ marginTop: 4, fontSize: 11.5, color: "var(--eh-orange-dark)" }}>
                            <strong>Note:</strong> {item.adminNotes}
                          </div>
                        )}
                      </td>
                      <td>
                        <span className={`eh-badge ${STATUS_BADGE[item.status] || "eh-badge-muted"}`}>
                          {item.status}
                        </span>
                      </td>
                      <td>
                        <div style={{ display: "flex", gap: 6 }}>
                          <button type="button" className="eh-btn eh-btn-secondary eh-btn-sm" onClick={() => openEdit(item)}>
                            Update
                          </button>
                          <button
                            type="button"
                            className="eh-btn eh-btn-danger eh-btn-sm"
                            onClick={() => handleDelete(item)}
                            title="Delete inquiry"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  )
}
