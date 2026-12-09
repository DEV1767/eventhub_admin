import React, { useCallback, useEffect, useState } from "react"
import { Activity, Bot, ChevronDown, ChevronUp, Cpu, Filter, RefreshCw, Sparkles } from "lucide-react"
import adminApi from "../api/adminApi"
import { useAdminAuth } from "../context/AdminAuthContext"
import ManualModeNotice from "../components/ManualModeNotice"
import { SimpleBarChart } from "../components/Charts"

export default function AiLogsPage() {
  const { manualMode } = useAdminAuth()
  const [range, setRange] = useState("24h")
  const [kind, setKind] = useState("all")
  const [llmOnly, setLlmOnly] = useState(false)
  const [q, setQ] = useState("")
  const [summary, setSummary] = useState(null)
  const [items, setItems] = useState([])
  const [nextCursor, setNextCursor] = useState(null)
  const [expandedId, setExpandedId] = useState(null)
  const [hasLoaded, setHasLoaded] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [ragTest, setRagTest] = useState(null)
  const [testingRag, setTestingRag] = useState(false)
  const [testQuery, setTestQuery] = useState("What is the schedule and registration fee?")

  const runRagDiagnostic = async (runSampleQuery = true) => {
    setTestingRag(true)
    setError("")
    try {
      const res = await adminApi.post("/ai-logs/test-rag", {
        runSampleQuery,
        query: testQuery.trim() || "What is the schedule and registration fee?"
      })
      setRagTest(res.data?.data || null)
      load(null, false, false)
    } catch (err) {
      setError(err?.response?.data?.message || "RAG health check failed")
    } finally {
      setTestingRag(false)
    }
  }

  const load = useCallback(async (cursor = null, append = false, forceRefresh = false) => {
    setLoading(true)
    setError("")
    try {
      const params = { range, kind, limit: 25 }
      if (llmOnly) params.llmOnly = "true"
      if (q.trim()) params.q = q.trim()
      if (cursor) params.cursor = cursor
      if (forceRefresh) params.refresh = "true"

      const res = await adminApi.get("/ai-logs", { params })
      const d = res.data?.data || {}
      setSummary(d.summary || null)
      setItems((prev) => (append ? [...prev, ...(d.items || [])] : d.items || []))
      setNextCursor(d.nextCursor || null)
      setHasLoaded(true)
    } catch (err) {
      setError(err?.response?.data?.message || "Failed to load AI & RAG query logs")
    } finally {
      setLoading(false)
    }
  }, [range, kind, llmOnly, q])

  useEffect(() => {
    if (!manualMode) {
      load(null, false)
    }
  }, [load, manualMode])

  useEffect(() => {
    const onRefresh = () => load(null, false, true)
    window.addEventListener("admin:refresh", onRefresh)
    return () => window.removeEventListener("admin:refresh", onRefresh)
  }, [load])

  const today = summary?.today || {}
  const limits = summary?.limits || {}
  const rangeTotals = summary?.rangeTotals || {}
  const rpm = summary?.rpm || {}
  const rpmUsedNow = rpm.currentMinuteRpm || 0
  const rpmLimit = rpm.rpmLimit || limits.rpmLimit || 30
  const rpmPct = rpmLimit > 0 ? Math.min(100, Math.round((rpmUsedNow / rpmLimit) * 100)) : 0
  const dailyTokenLimit = limits.dailyTokenLimit || 200000
  const dailyCallLimit = limits.dailyCallLimit || 1000
  const usedTokensToday = today.totalTokens || 0
  const tokenPct = dailyTokenLimit > 0 ? Math.min(100, Math.round((usedTokensToday / dailyTokenLimit) * 100)) : 0

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800 }}>RAG &amp; Agent Query Logs</h1>
          <div style={{ fontSize: 12.5, color: "var(--eh-ink-muted)" }}>
            Questions users ask, AI replies, LLM call counts &amp; token consumption ({limits.model || "openai/gpt-oss-20b"})
          </div>
        </div>

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <select className="eh-select" style={{ width: 120 }} value={range} onChange={(e) => setRange(e.target.value)}>
            <option value="15m">Last 15m</option>
            <option value="1h">Last 1h</option>
            <option value="6h">Last 6h</option>
            <option value="24h">Last 24h</option>
            <option value="3d">Last 3d</option>
          </select>
          <button
            type="button"
            className="eh-btn eh-btn-secondary eh-btn-sm"
            onClick={() => runRagDiagnostic(true)}
            disabled={testingRag}
          >
            <Sparkles size={14} /> {testingRag ? "Checking RAG..." : "Check RAG Working"}
          </button>
          <button
            type="button"
            className="eh-btn eh-btn-primary eh-btn-sm"
            onClick={() => load(null, false, true)}
            disabled={loading}
          >
            <RefreshCw size={14} className={loading ? "eh-spin" : ""} /> Refresh
          </button>
        </div>
      </div>

      {ragTest && (
        <div className="eh-card" style={{ display: "grid", gap: 10 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
            <strong>RAG Engine &amp; Redis Cache Diagnostic</strong>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              <span className={`eh-badge ${ragTest.health?.redisConnected ? "eh-badge-success" : "eh-badge-danger"}`}>
                Redis Cache: {ragTest.health?.redisConnected ? `${ragTest.health.cachedAnswerCount} cached` : "Offline"}
              </span>
              <span className={`eh-badge ${ragTest.health?.qdrantOk ? "eh-badge-success" : "eh-badge-warn"}`}>
                Qdrant: {ragTest.health?.qdrantOk ? `${ragTest.health.qdrantPoints} pts` : "Unavailable"}
              </span>
              <span className={`eh-badge ${ragTest.health?.groqConfigured ? "eh-badge-success" : "eh-badge-danger"}`}>
                Groq: {ragTest.health?.groqConfigured ? ragTest.health.primaryModel : "Missing Key"}
              </span>
              {ragTest.health?.pythonAiConfigured && (
                <span className={`eh-badge ${ragTest.health?.pythonAiOk ? "eh-badge-success" : "eh-badge-warn"}`}>
                  Python AI: {ragTest.health.pythonAiOk ? "Online" : "Offline (Node Fallback)"}
                </span>
              )}
            </div>
          </div>

          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <input
              className="eh-input"
              style={{ flex: 1, minWidth: 220 }}
              value={testQuery}
              onChange={(e) => setTestQuery(e.target.value)}
              placeholder="Test RAG query..."
            />
            <button type="button" className="eh-btn eh-btn-secondary eh-btn-sm" onClick={() => runRagDiagnostic(true)} disabled={testingRag}>
              Run Test Query
            </button>
            <button type="button" className="eh-btn eh-btn-secondary eh-btn-sm" onClick={() => setRagTest(null)}>
              Close
            </button>
          </div>

          {ragTest.sample && (
            <div style={{ background: "var(--eh-bg-subtle)", borderRadius: 10, padding: 10, fontSize: 12.5 }}>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 6 }}>
                <strong>Event:</strong> {ragTest.sample.eventTitle}
                <span className={`eh-badge ${ragTest.sample.cached ? "eh-badge-success" : "eh-badge-orange"}`}>
                  {ragTest.sample.cached ? "CACHE HIT (0 tokens)" : `LLM (${ragTest.sample.model || "groq"})`}
                </span>
                <span className="eh-badge eh-badge-muted">{ragTest.sample.latencyMs} ms</span>
                <span className="eh-badge eh-badge-muted">{ragTest.sample.totalTokens} tokens</span>
              </div>
              {ragTest.sample.error ? (
                <div className="eh-alert eh-alert-danger">{ragTest.sample.error}</div>
              ) : (
                <div style={{ whiteSpace: "pre-wrap" }}>{ragTest.sample.answer || "—"}</div>
              )}
            </div>
          )}
        </div>
      )}

      {error && <div className="eh-alert eh-alert-danger">{error}</div>}

      {hasLoaded && (
        <>
          <div className="eh-grid eh-grid-4">
            <div className="eh-kpi">
              <div className="eh-kpi-label">LLM Calls (Today)</div>
              <div className="eh-kpi-value">
                {(today.llmCalls || 0).toLocaleString()}{" "}
                <span style={{ fontSize: 14, fontWeight: 600, color: "var(--eh-ink-muted)" }}>
                  / {dailyCallLimit.toLocaleString()}
                </span>
              </div>
              <div className="eh-kpi-sub">
                Range: {rangeTotals.llmCalls || 0} LLM calls · {rangeTotals.totalQueries || 0} total queries
              </div>
            </div>

            <div className="eh-kpi">
              <div className="eh-kpi-label">Tokens Used (Today)</div>
              <div className="eh-kpi-value">{usedTokensToday.toLocaleString()}</div>
              <div className="eh-kpi-sub">
                In: {(today.promptTokens || 0).toLocaleString()} · Out: {(today.completionTokens || 0).toLocaleString()}
              </div>
            </div>

            <div className="eh-kpi">
              <div className="eh-kpi-label">RAG vs Ops Agent ({range})</div>
              <div className="eh-kpi-value">
                {rangeTotals.ragQueries || 0} <span style={{ fontSize: 15, color: "var(--eh-ink-muted)" }}>/</span> {rangeTotals.agentQueries || 0}
              </div>
              <div className="eh-kpi-sub">
                Cache hits: {rangeTotals.cacheHits || 0} · Small-talk (0 tok): {rangeTotals.smallTalkHits || 0} · Fallbacks: {rangeTotals.fallbackQueries || 0} · Blocked: {rangeTotals.blockedQueries || 0}
              </div>
            </div>

            <div className="eh-kpi">
              <div className="eh-kpi-label">Requests / Min (Live)</div>
              <div
                className="eh-kpi-value"
                style={{
                  color: rpmPct >= 95 ? "var(--eh-danger)" : rpmPct >= 80 ? "var(--eh-warn)" : "var(--eh-ink)"
                }}
              >
                {rpmUsedNow} <span style={{ fontSize: 14, fontWeight: 600, color: "var(--eh-ink-muted)" }}>/ {rpmLimit} RPM</span>
              </div>
              <div className="eh-kpi-sub">
                Peak (15m): {rpm.peakRpm15m || 0}/min · Queries this min: {rpm.currentMinuteQueries || 0}
              </div>
            </div>
          </div>

          <div className="eh-grid eh-grid-2">
            <div className="eh-card">
              <div className="eh-card-header" style={{ marginBottom: 10 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <Cpu size={16} style={{ color: "var(--eh-orange-dark)" }} />
                  <strong style={{ fontSize: 14 }}>Daily Token Budget Usage</strong>
                </div>
                <span className="eh-badge eh-badge-orange">
                  {usedTokensToday.toLocaleString()} / {dailyTokenLimit.toLocaleString()} ({tokenPct}%)
                </span>
              </div>
              <div style={{ height: 10, background: "var(--eh-border-soft)", borderRadius: 999, overflow: "hidden" }}>
                <div
                  style={{
                    width: `${tokenPct}%`,
                    height: "100%",
                    background: tokenPct >= 90 ? "var(--eh-danger)" : tokenPct >= 75 ? "var(--eh-warn)" : "linear-gradient(90deg, #FF7A1A, #EA580C)"
                  }}
                />
              </div>
              <div style={{ fontSize: 12, color: "var(--eh-ink-muted)", marginTop: 8 }}>
                Range tokens: <strong>{(rangeTotals.totalTokens || 0).toLocaleString()}</strong> · Avg latency:{" "}
                <strong>{rangeTotals.avgLatencyMs || 0} ms</strong>
                {limits.groqLimitTokens ? ` · Groq TPM: ${limits.groqRemainingTokens ?? "—"} / ${limits.groqLimitTokens}` : ""}
              </div>
            </div>

            <div className="eh-card">
              <div className="eh-card-header" style={{ marginBottom: 10 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <Activity size={16} style={{ color: "var(--eh-orange-dark)" }} />
                  <strong style={{ fontSize: 14 }}>LLM Requests / Minute (Last 15m)</strong>
                </div>
                <span className={`eh-badge ${rpmPct >= 95 ? "eh-badge-danger" : rpmPct >= 80 ? "eh-badge-warn" : "eh-badge-success"}`}>
                  {rpmUsedNow} / {rpmLimit} this min ({rpmPct}%)
                </span>
              </div>
              <SimpleBarChart items={rpm.series || []} labelKey="label" valueKey="llmCalls" />
            </div>
          </div>
        </>
      )}

      <div className="eh-card" style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
        <select className="eh-select" style={{ width: 170 }} value={kind} onChange={(e) => setKind(e.target.value)}>
          <option value="all">All (RAG + Agent)</option>
          <option value="rag">Student RAG Chat</option>
          <option value="agent">Ops Agent Queries</option>
        </select>

        <input
          className="eh-input"
          style={{ flex: 1, minWidth: 200 }}
          placeholder="Search question, answer, event, or tool..."
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />

        <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, fontWeight: 600, cursor: "pointer" }}>
          <input type="checkbox" checked={llmOnly} onChange={(e) => setLlmOnly(e.target.checked)} />
          LLM Calls Only
        </label>

        <button type="button" className="eh-btn eh-btn-primary eh-btn-sm" onClick={() => load(null, false, false)}>
          <Filter size={14} /> Apply
        </button>
      </div>

      <div className="eh-card">
        {loading && items.length === 0 ? (
          <div>Loading AI &amp; RAG queries...</div>
        ) : !hasLoaded && items.length === 0 ? (
          <ManualModeNotice onFetch={() => load(null, false)} loading={loading} />
        ) : items.length === 0 ? (
          <div style={{ color: "var(--eh-ink-muted)" }}>No RAG or Agent queries logged in this range yet.</div>
        ) : (
          <div className="eh-table-wrap">
            <table className="eh-table">
              <thead>
                <tr>
                  <th>Time</th>
                  <th>User &amp; Event</th>
                  <th>Type / Engine</th>
                  <th>Question &amp; Reply</th>
                  <th>Tokens</th>
                  <th>Latency</th>
                  <th>View</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => {
                  const isOpen = expandedId === item._id
                  return (
                    <React.Fragment key={item._id}>
                      <tr>
                        <td style={{ fontSize: 12, whiteSpace: "nowrap" }}>
                          {new Date(item.timestamp).toLocaleString()}
                        </td>
                        <td style={{ fontSize: 12.5 }}>
                          <div style={{ fontWeight: 700 }}>
                            {item.user?.name || (item.userRole !== "anonymous" ? item.userRole : "Anonymous")}
                          </div>
                          <div style={{ fontSize: 11.5, color: "var(--eh-ink-muted)" }}>
                            {item.eventTitle || item.eventId || "All Events"}
                          </div>
                        </td>
                        <td>
                          <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
                            <span className={`eh-badge ${item.kind === "agent" ? "eh-badge-warn" : "eh-badge-orange"}`}>
                              {item.kind === "agent" ? <Bot size={11} /> : <Sparkles size={11} />}
                              {item.kind.toUpperCase()}
                            </span>
                            <span className={`eh-badge ${item.llmCalled ? "eh-badge-success" : "eh-badge-muted"}`}>
                              {item.llmCalled ? item.model || item.provider || "LLM" : item.toolUsed || item.source || "No LLM"}
                            </span>
                          </div>
                        </td>
                        <td style={{ maxWidth: 360 }}>
                          <div style={{ fontSize: 12.5, fontWeight: 700, color: "var(--eh-ink)" }}>
                            Q: {item.query?.slice(0, 120)}
                            {(item.query?.length || 0) > 120 ? "..." : ""}
                          </div>
                          <div style={{ fontSize: 12, color: "var(--eh-ink-muted)", marginTop: 2 }}>
                            A: {item.answer?.slice(0, 120) || "—"}
                            {(item.answer?.length || 0) > 120 ? "..." : ""}
                          </div>
                        </td>
                        <td className="mono" style={{ fontSize: 12, whiteSpace: "nowrap" }}>
                          {item.llmCalled ? (
                            <>
                              <strong>{(item.totalTokens || 0).toLocaleString()}</strong>
                              {item.estimatedTokens ? " (est)" : ""}
                              <div style={{ fontSize: 11, color: "var(--eh-ink-muted)" }}>
                                {item.promptTokens || 0}p + {item.completionTokens || 0}c
                              </div>
                            </>
                          ) : (
                            "0"
                          )}
                        </td>
                        <td className="mono" style={{ fontSize: 12 }}>{item.latencyMs || 0} ms</td>
                        <td>
                          <button
                            type="button"
                            className="eh-btn eh-btn-secondary eh-btn-sm"
                            onClick={() => setExpandedId(isOpen ? null : item._id)}
                          >
                            {isOpen ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                            {isOpen ? "Hide" : "Full"}
                          </button>
                        </td>
                      </tr>
                      {isOpen && (
                        <tr>
                          <td colSpan={7} style={{ background: "var(--eh-bg-subtle)" }}>
                            <div style={{ display: "grid", gap: 10, padding: "6px 2px" }}>
                              <div>
                                <div style={{ fontSize: 11, fontWeight: 800, color: "var(--eh-orange-dark)", textTransform: "uppercase", marginBottom: 4 }}>
                                  User Question
                                </div>
                                <div style={{ whiteSpace: "pre-wrap", fontSize: 13, background: "#fff", padding: 10, borderRadius: 10, border: "1px solid var(--eh-border-soft)" }}>
                                  {item.query}
                                </div>
                              </div>
                              <div>
                                <div style={{ fontSize: 11, fontWeight: 800, color: "var(--eh-ink-muted)", textTransform: "uppercase", marginBottom: 4 }}>
                                  AI / Agent Reply ({item.source} · status: {item.status})
                                </div>
                                <div style={{ whiteSpace: "pre-wrap", fontSize: 13, background: "#fff", padding: 10, borderRadius: 10, border: "1px solid var(--eh-border-soft)" }}>
                                  {item.answer || item.errorMessage || "—"}
                                </div>
                              </div>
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
        )}

        {nextCursor && (
          <div style={{ marginTop: 14, display: "flex", justifyContent: "center" }}>
            <button
              type="button"
              className="eh-btn eh-btn-secondary"
              disabled={loading}
              onClick={() => load(nextCursor, true, false)}
            >
              Load More
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
