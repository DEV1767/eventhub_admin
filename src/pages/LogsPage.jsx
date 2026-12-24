import React, { useCallback, useEffect, useState } from "react"
import { Link, useSearchParams } from "react-router-dom"
import { ChevronDown, ChevronUp, ExternalLink, Filter, Pin, PinOff, RefreshCw, Trash2 } from "lucide-react"
import adminApi from "../api/adminApi"
import { useAdminAuth } from "../context/AdminAuthContext"
import ManualModeNotice from "../components/ManualModeNotice"
import StepUpModal from "../components/StepUpModal"

export default function LogsPage({ scope = "app", title = "Main App Logs" }) {
  const { manualMode } = useAdminAuth()
  const [searchParams] = useSearchParams()
  const [filters, setFilters] = useState({
    route: searchParams.get("route") || "",
    status: searchParams.get("status") || "",
    category: "",
    userId: "",
    ip: "",
    serverName: searchParams.get("serverName") || ""
  })
  const [items, setItems] = useState([])
  const [nextCursor, setNextCursor] = useState(null)
  const [hasLoaded, setHasLoaded] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [message, setMessage] = useState("")
  const [expandedId, setExpandedId] = useState(null)

  // Delete-by-filter / Clear-all / Purge-DB modal state
  const [loggingStatus, setLoggingStatus] = useState(null)
  const [loggingBusy, setLoggingBusy] = useState(false)
  const [busyRowKey, setBusyRowKey] = useState("")
  const [durationMins, setDurationMins] = useState("60")
  const [dryRunInfo, setDryRunInfo] = useState(null)
  const [clearModalOpen, setClearModalOpen] = useState(false)
  const [clearTyped, setClearTyped] = useState("")
  const [includePinned, setIncludePinned] = useState(false)
  const [purgeModalOpen, setPurgeModalOpen] = useState(false)
  const [purgeTyped, setPurgeTyped] = useState("")
  const [purgeIncludePinned, setPurgeIncludePinned] = useState(false)
  const [purgeClearMetrics, setPurgeClearMetrics] = useState(true)
  const [purgeBusy, setPurgeBusy] = useState(false)
  const [stepUpState, setStepUpState] = useState({ open: false, action: "", target: null, summary: "", mode: "" })

  const loadLogs = useCallback(async (cursor = null, append = false, forceRefresh = false) => {
    setLoading(true)
    setError("")
    try {
      const params = { limit: 25, scope }
      Object.entries(filters).forEach(([k, v]) => {
        if (v) params[k] = v
      })
      if (cursor) params.cursor = cursor
      if (forceRefresh) params.refresh = "true"
      const res = await adminApi.get("/logs", { params })
      const d = res.data?.data || {}
      setItems((prev) => (append ? [...prev, ...(d.items || [])] : d.items || []))
      setNextCursor(d.nextCursor || null)
      if (d.loggingStatus) setLoggingStatus(d.loggingStatus)
      setHasLoaded(true)
    } catch (err) {
      setError(err?.response?.data?.message || "Failed to load logs")
    } finally {
      setLoading(false)
    }
  }, [filters, scope])

  useEffect(() => {
    if (!manualMode) {
      loadLogs(null, false)
    }
  }, [loadLogs, manualMode])

  useEffect(() => {
    const onRefresh = () => loadLogs(null, false, true)
    window.addEventListener("admin:refresh", onRefresh)
    return () => window.removeEventListener("admin:refresh", onRefresh)
  }, [loadLogs])

  const startDryRunDelete = async () => {
    if (busyRowKey) return
    setBusyRowKey("dryRun")
    setError("")
    try {
      const res = await adminApi.post("/logs/delete-by-filter", { dryRun: true, filter: filters })
      setDryRunInfo(res.data?.data || null)
    } catch (err) {
      setError(err?.response?.data?.message || "Failed to count matching logs")
    } finally {
      setBusyRowKey("")
    }
  }

  const executeJobUntilDone = async (initialEndpoint, body, stepUpToken) => {
    let res = await adminApi.post(initialEndpoint, body, {
      headers: { "X-StepUp-Token": stepUpToken }
    })
    let result = res.data?.data || {}
    while (result && result.done === false && result.jobId) {
      res = await adminApi.post(`/logs/jobs/${result.jobId}/continue`, {})
      result = res.data?.data || {}
    }
    return result
  }

  const handleStepUpVerified = async (token) => {
    const mode = stepUpState.mode
    setStepUpState({ open: false, action: "", target: null, summary: "", mode: "" })
    setMessage("")
    setError("")
    try {
      if (mode === "filter") {
        const res = await executeJobUntilDone(
          "/logs/delete-by-filter",
          { dryRun: false, filter: filters },
          token
        )
        setDryRunInfo(null)
        setMessage(`Deleted ${res.deleted || 0} matching logs.`)
      } else if (mode === "clearAll") {
        const res = await executeJobUntilDone(
          "/logs/clear-all",
          { includePinned },
          token
        )
        setClearModalOpen(false)
        setClearTyped("")
        setMessage(`Cleared ${res.deleted || 0} logs.`)
      }
      loadLogs(null, false)
    } catch (err) {
      setError(err?.response?.data?.message || "Log deletion failed")
    }
  }

  const handleToggleLoggingMode = async (nextMode) => {
    setLoggingBusy(true)
    setError("")
    setMessage("")
    try {
      const mins = nextMode === "full" ? Number(durationMins || 0) : 0
      const res = await adminApi.post("/ops/switches", {
        loggingMode: nextMode,
        loggingDurationMinutes: mins > 0 ? mins : 0,
        reason: `Admin Logs toggle -> ${nextMode}`
      })
      const sw = res.data?.data?.switches || {}
      setLoggingStatus({ mode: sw.loggingMode || nextMode, loggingUntil: sw.loggingUntil || null })
      setMessage(
        nextMode === "full"
          ? `Full logging started${mins > 0 ? ` for ${mins} minutes` : " (manual until stopped)"}.`
          : "Switched to Silent mode: 2xx/3xx requests ignored; only 4xx/5xx errors will log."
      )
    } catch (err) {
      setError(err?.response?.data?.message || "Failed to update logging mode")
    } finally {
      setLoggingBusy(false)
    }
  }

  const handlePurgeDatabaseLogs = async () => {
    setPurgeBusy(true)
    setError("")
    setMessage("")
    try {
      const res = await adminApi.post("/logs/purge-db", {
        confirm: purgeTyped.trim(),
        includePinned: purgeIncludePinned,
        clearMetricsAndGroups: purgeClearMetrics,
        reason: "Purged request logs from database via Admin Logs page"
      })
      const d = res.data?.data || {}
      setPurgeModalOpen(false)
      setPurgeTyped("")
      setMessage(
        `Deleted ${d.deletedRequestLogs || 0} request logs, ${d.deletedErrorGroups || 0} error groups, ${d.deletedMetrics || 0} metric rows, and cleared ${d.clearedRedisBuffer || 0} buffered Redis logs.`
      )
      loadLogs(null, false, true)
    } catch (err) {
      setError(err?.response?.data?.message || "Failed to delete logs from database")
    } finally {
      setPurgeBusy(false)
    }
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800 }}>{title}</h1>
          <div style={{ fontSize: 12.5, color: "var(--eh-ink-muted)" }}>
            {scope === "admin"
              ? "Requests to /api/v1/admin/* and admin actor traffic only."
              : "Main application traffic only (admin portal requests excluded)."}
          </div>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <button type="button" className="eh-btn eh-btn-primary eh-btn-sm" onClick={() => loadLogs(null, false, true)} disabled={loading}>
            <RefreshCw size={14} /> Refresh
          </button>
          <button type="button" className="eh-btn eh-btn-secondary eh-btn-sm" disabled={Boolean(busyRowKey)} onClick={startDryRunDelete}>
            <Trash2 size={14} /> {busyRowKey === "dryRun" ? "Counting..." : "Delete Filtered"}
          </button>
          <button type="button" className="eh-btn eh-btn-danger eh-btn-sm" onClick={() => setPurgeModalOpen(true)}>
            <Trash2 size={14} /> Delete Logs from DB
          </button>
        </div>
      </div>

      {scope !== "admin" && (
        <div
          className="eh-card"
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 10,
            padding: "10px 14px"
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <span className={`eh-badge ${loggingStatus?.mode === "full" ? "eh-badge-success" : "eh-badge-warn"}`}>
              {loggingStatus?.mode === "full" ? "Full Logging Active" : "Silent Mode · Errors Only"}
            </span>
            <span style={{ fontSize: 12.5, color: "var(--eh-ink-muted)" }}>
              {loggingStatus?.mode === "full"
                ? loggingStatus.loggingUntil
                  ? `Capturing all requests until ${new Date(loggingStatus.loggingUntil).toLocaleTimeString()}`
                  : "Capturing all 2xx/3xx/4xx/5xx requests until stopped."
                : "200/success HTTP requests are ignored (zero Redis & DB log writes). All 4xx/5xx errors, emails, AI & RAG still log."}
            </span>
          </div>

          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            {loggingStatus?.mode !== "full" ? (
              <>
                <select
                  className="eh-select"
                  style={{ width: 120 }}
                  value={durationMins}
                  onChange={(e) => setDurationMins(e.target.value)}
                >
                  <option value="30">For 30 min</option>
                  <option value="60">For 1 hour</option>
                  <option value="240">For 4 hours</option>
                  <option value="0">Until stopped</option>
                </select>
                <button
                  type="button"
                  className="eh-btn eh-btn-primary eh-btn-sm"
                  onClick={() => handleToggleLoggingMode("full")}
                  disabled={loggingBusy}
                >
                  Start Full Logging
                </button>
              </>
            ) : (
              <button
                type="button"
                className="eh-btn eh-btn-secondary eh-btn-sm"
                onClick={() => handleToggleLoggingMode("errors_only")}
                disabled={loggingBusy}
              >
                Stop to Silent Mode
              </button>
            )}
          </div>
        </div>
      )}

      {error && <div className="eh-alert eh-alert-danger">{error}</div>}
      {message && <div className="eh-alert eh-alert-success">{message}</div>}

      <div className="eh-card" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 10 }}>
        <input className="eh-input" placeholder="Route pattern (/api/v1/...)" value={filters.route} onChange={(e) => setFilters({ ...filters, route: e.target.value })} />
        <select className="eh-select" value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value })}>
          <option value="">All Statuses</option>
          <option value="errors">Errors (4xx + 5xx)</option>
          <option value="2xx">2xx</option>
          <option value="4xx">4xx</option>
          <option value="5xx">5xx</option>
        </select>
        <input className="eh-input" placeholder="Category (Auth, Database...)" value={filters.category} onChange={(e) => setFilters({ ...filters, category: e.target.value })} />
        <input className="eh-input" placeholder="User ID" value={filters.userId} onChange={(e) => setFilters({ ...filters, userId: e.target.value })} />
        <input className="eh-input" placeholder="Client IP" value={filters.ip} onChange={(e) => setFilters({ ...filters, ip: e.target.value })} />
        <input className="eh-input" placeholder="Server (server-1, server-2...)" value={filters.serverName} onChange={(e) => setFilters({ ...filters, serverName: e.target.value })} />
        <button type="button" className="eh-btn eh-btn-primary" onClick={() => loadLogs(null, false)}>
          <Filter size={14} /> Apply Filters
        </button>
      </div>

      <div className="eh-card">
        {loading && items.length === 0 ? (
          <div>Loading logs...</div>
        ) : !hasLoaded && items.length === 0 ? (
          <ManualModeNotice onFetch={() => loadLogs(null, false)} loading={loading} />
        ) : items.length === 0 ? (
          <div style={{ color: "var(--eh-ink-muted)" }}>No request logs match your filters.</div>
        ) : (
          <>
            <div className="eh-table-wrap">
              <table className="eh-table">
                <thead>
                  <tr>
                    <th>Time</th>
                    <th>Endpoint</th>
                    <th>Server</th>
                    <th>Status</th>
                    <th>Duration</th>
                    <th>User</th>
                    <th>Error</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((log) => {
                    const rowId = log._id || log.requestId
                    const isExpanded = expandedId === rowId
                    return (
                    <React.Fragment key={rowId}>
                    <tr>
                      <td style={{ fontSize: 12, whiteSpace: "nowrap" }}>
                        <Link to={`/admin/trace/${log.requestId}`} style={{ color: "var(--eh-orange-dark)", fontWeight: 700 }}>
                          {new Date(log.timestamp).toLocaleTimeString()}
                        </Link>
                        <div className="mono" style={{ fontSize: 11, color: "var(--eh-ink-faint)" }}>
                          {log.requestId.slice(0, 8)}
                        </div>
                      </td>
                      <td>
                        <span className="eh-badge eh-badge-orange" style={{ marginRight: 6 }}>{log.method}</span>
                        <span className="mono" style={{ fontSize: 12.5 }}>{log.route}</span>
                      </td>
                      <td>
                        <span className="eh-badge eh-badge-muted mono">{log.serverName || "—"}</span>
                      </td>
                      <td>
                        <span className={`eh-badge ${log.status >= 500 ? "eh-badge-danger" : log.status >= 400 ? "eh-badge-warn" : "eh-badge-success"}`}>
                          {log.status}
                        </span>
                      </td>
                      <td className="mono">{log.durationMs}ms</td>
                      <td style={{ fontSize: 12 }}>
                        {log.user ? log.user.name : "Anonymous"}
                      </td>
                      <td style={{ minWidth: 240, maxWidth: 420, whiteSpace: "normal", wordBreak: "break-word", fontSize: 12.5 }}>
                        {log.errorMessage ? (
                          <div>
                            {log.errorCategory && (
                              <span className="eh-badge eh-badge-danger" style={{ marginRight: 6 }}>
                                {log.errorCategory}
                              </span>
                            )}
                            <span>{log.errorMessage}</span>
                          </div>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td>
                        <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                          <button
                            type="button"
                            className="eh-btn eh-btn-secondary eh-btn-sm"
                            onClick={() => setExpandedId(isExpanded ? null : rowId)}
                            title="Expand full details & stack"
                          >
                            {isExpanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                          </button>
                          <Link
                            to={`/admin/trace/${log.requestId}`}
                            className="eh-btn eh-btn-secondary eh-btn-sm"
                            title="Open full trace"
                          >
                            <ExternalLink size={13} />
                          </Link>
                          <button
                            type="button"
                            className="eh-btn eh-btn-secondary eh-btn-sm"
                            disabled={busyRowKey === `pin:${log.requestId}` || busyRowKey === `del:${log.requestId}`}
                            onClick={async () => {
                              setBusyRowKey(`pin:${log.requestId}`)
                              try {
                                await adminApi.post(`/logs/${log.requestId}/${log.pinned ? "unpin" : "pin"}`)
                                await loadLogs(null, false)
                              } catch (err) {
                                setError(err?.response?.data?.message || "Failed to update pin state")
                              } finally {
                                setBusyRowKey("")
                              }
                            }}
                            title={log.pinned ? "Unpin" : "Pin permanently"}
                          >
                            {busyRowKey === `pin:${log.requestId}` ? (
                              <RefreshCw size={13} className="eh-spin" />
                            ) : log.pinned ? (
                              <PinOff size={13} />
                            ) : (
                              <Pin size={13} />
                            )}
                          </button>
                          <button
                            type="button"
                            className="eh-btn eh-btn-secondary eh-btn-sm"
                            disabled={busyRowKey === `pin:${log.requestId}` || busyRowKey === `del:${log.requestId}`}
                            onClick={async () => {
                              if (!window.confirm(`Delete log ${log.requestId}?`)) return
                              setBusyRowKey(`del:${log.requestId}`)
                              try {
                                await adminApi.delete(`/logs/${log.requestId}`)
                                await loadLogs(null, false)
                              } catch (err) {
                                setError(err?.response?.data?.message || "Failed to delete log")
                              } finally {
                                setBusyRowKey("")
                              }
                            }}
                            title="Delete log"
                          >
                            {busyRowKey === `del:${log.requestId}` ? <RefreshCw size={13} className="eh-spin" /> : <Trash2 size={13} />}
                          </button>
                        </div>
                      </td>
                    </tr>
                    {isExpanded && (
                      <tr>
                        <td colSpan={8} style={{ background: "var(--eh-bg-subtle)" }}>
                          <div style={{ display: "flex", flexDirection: "column", gap: 8, fontSize: 12 }}>
                            <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
                              <span><strong>requestId:</strong> <code className="mono">{log.requestId}</code></span>
                              <span><strong>Server:</strong> <code className="mono">{log.serverName || "—"}</code></span>
                              <span><strong>IP:</strong> <code className="mono">{log.ip || "—"}</code></span>
                              <span><strong>Role:</strong> {log.role || "anonymous"}</span>
                              {log.errorFingerprint && <span><strong>Fingerprint:</strong> <code className="mono">{log.errorFingerprint}</code></span>}
                            </div>
                            {log.errorMessage && (
                              <div>
                                <strong>Full Error:</strong> {log.errorMessage}
                              </div>
                            )}
                            {log.stack && (
                              <pre style={{ margin: 0, padding: 10, background: "#0F172A", color: "#F8FAFC", borderRadius: 8, fontSize: 11.5, overflowX: "auto" }}>
                                {log.stack}
                              </pre>
                            )}
                          </div>
                        </td>
                      </tr>
                    )}
                    </React.Fragment>
                    )
                  })}
                </tbody>
              </table>
            </div>

            {nextCursor && (
              <div style={{ marginTop: 14, textAlign: "center" }}>
                <button type="button" className="eh-btn eh-btn-secondary" onClick={() => loadLogs(nextCursor, true)} disabled={loading}>
                  {loading ? "Loading..." : "Load More"}
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {/* Dry-run Confirmation Modal */}
      {dryRunInfo && (
        <div className="eh-modal-backdrop">
          <div className="eh-modal">
            <div className="eh-modal-head">
              <strong>Confirm Filtered Deletion</strong>
            </div>
            <div className="eh-modal-body">
              <div className="eh-alert eh-alert-warn">
                This will delete <strong>{dryRunInfo.count}</strong> unpinned matching logs.
              </div>
              <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
                <button type="button" className="eh-btn eh-btn-secondary" onClick={() => setDryRunInfo(null)}>Cancel</button>
                <button
                  type="button"
                  className="eh-btn eh-btn-danger"
                  disabled={dryRunInfo.count === 0}
                  onClick={() =>
                    setStepUpState({
                      open: true,
                      action: "logs.deleteByFilter",
                      target: { type: "logsFilter", filterHash: dryRunInfo.filterHash },
                      summary: `Delete ${dryRunInfo.count} logs matching filter`,
                      mode: "filter"
                    })
                  }
                >
                  Proceed with OTP
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Clear-all Confirmation Modal */}
      {clearModalOpen && (
        <div className="eh-modal-backdrop">
          <div className="eh-modal">
            <div className="eh-modal-head">
              <strong>Clear All Request Logs</strong>
            </div>
            <div className="eh-modal-body">
              <div className="eh-alert eh-alert-danger">
                This will permanently clear request logs (audit trail is never touched).
              </div>
              <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}>
                <input type="checkbox" checked={includePinned} onChange={(e) => setIncludePinned(e.target.checked)} />
                Also delete pinned logs
              </label>
              <div>
                <label style={{ display: "block", fontSize: 12, fontWeight: 700, marginBottom: 4 }}>
                  Type <code>CLEAR ALL</code> to confirm
                </label>
                <input className="eh-input" value={clearTyped} onChange={(e) => setClearTyped(e.target.value)} />
              </div>
              <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
                <button type="button" className="eh-btn eh-btn-secondary" onClick={() => setClearModalOpen(false)}>Cancel</button>
                <button
                  type="button"
                  className="eh-btn eh-btn-danger"
                  disabled={clearTyped.trim() !== "CLEAR ALL"}
                  onClick={() =>
                    setStepUpState({
                      open: true,
                      action: "logs.clearAll",
                      target: { type: "logsClearAll", includePinned },
                      summary: `Clear all request logs (${includePinned ? "including pinned" : "excluding pinned"})`,
                      mode: "clearAll"
                    })
                  }
                >
                  Proceed with OTP
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Delete Logs from DB Modal */}
      {purgeModalOpen && (
        <div className="eh-modal-backdrop">
          <div className="eh-modal">
            <div className="eh-modal-head">
              <strong>Delete Logs from Database</strong>
            </div>
            <div className="eh-modal-body">
              <div className="eh-alert eh-alert-danger">
                Deletes HTTP request logs from MongoDB &amp; clears Redis log buffer. Email logs, AI/RAG logs, and Admin audit trail are preserved.
              </div>
              <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}>
                <input
                  type="checkbox"
                  checked={purgeClearMetrics}
                  onChange={(e) => setPurgeClearMetrics(e.target.checked)}
                />
                Also clear Error Groups &amp; 1-min Traffic Metrics
              </label>
              <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}>
                <input
                  type="checkbox"
                  checked={purgeIncludePinned}
                  onChange={(e) => setPurgeIncludePinned(e.target.checked)}
                />
                Also delete pinned logs
              </label>
              <div>
                <label style={{ display: "block", fontSize: 12, fontWeight: 700, marginBottom: 4 }}>
                  Type <code>DELETE LOGS</code> to confirm
                </label>
                <input
                  className="eh-input"
                  placeholder="DELETE LOGS"
                  value={purgeTyped}
                  onChange={(e) => setPurgeTyped(e.target.value)}
                />
              </div>
              <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
                <button
                  type="button"
                  className="eh-btn eh-btn-secondary"
                  onClick={() => {
                    setPurgeModalOpen(false)
                    setPurgeTyped("")
                  }}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="eh-btn eh-btn-danger"
                  disabled={purgeBusy || purgeTyped.trim() !== "DELETE LOGS"}
                  onClick={handlePurgeDatabaseLogs}
                >
                  {purgeBusy ? "Deleting..." : "Delete Logs Now"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <StepUpModal
        open={stepUpState.open}
        action={stepUpState.action}
        target={stepUpState.target}
        summary={stepUpState.summary}
        onClose={() => setStepUpState({ open: false, action: "", target: null, summary: "", mode: "" })}
        onVerified={handleStepUpVerified}
      />
    </div>
  )
}
