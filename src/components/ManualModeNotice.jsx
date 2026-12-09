import React from "react"
import { Hand, RefreshCw } from "lucide-react"
import { useAdminAuth } from "../context/AdminAuthContext"

export default function ManualModeNotice({
  onFetch,
  loading = false,
  label = "On-Demand Mode is active — no automatic request was sent to save server hours."
}) {
  const { setManualMode } = useAdminAuth()

  return (
    <div
      className="eh-card"
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 12,
        flexWrap: "wrap",
        background: "var(--eh-bg-subtle)",
        borderStyle: "dashed"
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <Hand size={18} style={{ color: "var(--eh-orange-dark)", flexShrink: 0 }} />
        <div>
          <div style={{ fontSize: 13.5, fontWeight: 700, color: "var(--eh-ink)" }}>{label}</div>
          <div style={{ fontSize: 12, color: "var(--eh-ink-muted)" }}>
            Click Load Data to send a single request, or switch to Auto Load in the top bar.
          </div>
        </div>
      </div>

      <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
        <button
          type="button"
          className="eh-btn eh-btn-secondary eh-btn-sm"
          onClick={() => setManualMode(false)}
          disabled={loading}
        >
          Switch to Auto Load
        </button>
        <button
          type="button"
          className="eh-btn eh-btn-primary eh-btn-sm"
          onClick={onFetch}
          disabled={loading}
        >
          <RefreshCw size={14} className={loading ? "eh-spin" : ""} />
          {loading ? "Loading..." : "Load Data"}
        </button>
      </div>
    </div>
  )
}
