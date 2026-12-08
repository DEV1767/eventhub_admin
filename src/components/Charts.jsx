import React, { useState } from "react"

const COLORS = {
  c2xx: "#16A34A", // Green
  c4xx: "#EAB308", // Yellow
  c5xx: "#DC2626"  // Red
}

const formatTime = (iso) => {
  if (!iso) return ""
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ""
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
}

export function TrafficSeriesChart({ series = [] }) {
  const [hoveredIdx, setHoveredIdx] = useState(null)

  if (!series.length) {
    return <div style={{ color: "var(--eh-ink-muted)", fontSize: 13 }}>No traffic data in this window.</div>
  }

  const maxTotal = Math.max(
    1,
    ...series.map((s) => (s.count2xx || 0) + (s.count4xx || 0) + (s.count5xx || 0) || s.total || 0)
  )
  const width = 680
  const height = 190
  const padL = 34
  const padB = 26
  const chartW = width - padL - 12
  const chartH = height - padB - 14
  const slotW = chartW / series.length
  const barW = Math.max(6, Math.min(26, slotW - 4))

  const totals = series.reduce(
    (acc, s) => {
      acc.c2 += s.count2xx || 0
      acc.c4 += s.count4xx || 0
      acc.c5 += s.count5xx || 0
      return acc
    },
    { c2: 0, c4: 0, c5: 0 }
  )

  const hovered = hoveredIdx !== null ? series[hoveredIdx] : null

  return (
    <div style={{ overflowX: "auto" }}>
      <svg viewBox={`0 0 ${width} ${height}`} style={{ width: "100%", height: "auto", minWidth: 420 }}>
        {[0, 0.5, 1].map((pct) => {
          const y = 14 + chartH * (1 - pct)
          const label = Math.round(maxTotal * pct)
          return (
            <g key={pct}>
              <line x1={padL} y1={y} x2={width - 12} y2={y} stroke="#FFEDD5" strokeWidth="1" />
              <text x={padL - 6} y={y + 4} textAnchor="end" fontSize="10" fill="#64748B">
                {label}
              </text>
            </g>
          )
        })}

        {series.map((pt, idx) => {
          const c2 = pt.count2xx || 0
          const c4 = pt.count4xx || 0
          const c5 = pt.count5xx || 0
          const x = padL + idx * slotW + Math.max(0, (slotW - barW) / 2)

          const h2 = (c2 / maxTotal) * chartH
          const h4 = (c4 / maxTotal) * chartH
          const h5 = (c5 / maxTotal) * chartH

          const y5 = 14 + chartH - h5
          const y4 = y5 - h4
          const y2 = y4 - h2

          const showLabel =
            series.length <= 8 ||
            idx === 0 ||
            idx === Math.floor(series.length / 2) ||
            idx === series.length - 1

          return (
            <g
              key={pt.minute || idx}
              style={{ cursor: "pointer" }}
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
            >
              <rect
                x={padL + idx * slotW}
                y={14}
                width={slotW}
                height={chartH}
                fill={hoveredIdx === idx ? "rgba(255, 107, 0, 0.06)" : "transparent"}
              />
              {h2 > 0 && <rect x={x} y={y2} width={barW} height={h2} rx="2" fill={COLORS.c2xx} />}
              {h4 > 0 && <rect x={x} y={y4} width={barW} height={h4} rx="2" fill={COLORS.c4xx} />}
              {h5 > 0 && <rect x={x} y={y5} width={barW} height={h5} rx="2" fill={COLORS.c5xx} />}
              <title>{`${formatTime(pt.minute)} — 2xx: ${c2}, 4xx: ${c4}, 5xx: ${c5}`}</title>
              {showLabel && (
                <text
                  x={x + barW / 2}
                  y={height - 6}
                  textAnchor="middle"
                  fontSize="10"
                  fill="#64748B"
                >
                  {formatTime(pt.minute)}
                </text>
              )}
            </g>
          )
        })}
      </svg>

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, marginTop: 6 }}>
        <div style={{ display: "flex", gap: 16, fontSize: 12, color: "var(--eh-ink-body)", fontWeight: 600 }}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <span style={{ width: 10, height: 10, borderRadius: 3, background: COLORS.c2xx }} />
            2xx Success ({totals.c2})
          </span>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <span style={{ width: 10, height: 10, borderRadius: 3, background: COLORS.c4xx }} />
            4xx Client ({totals.c4})
          </span>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <span style={{ width: 10, height: 10, borderRadius: 3, background: COLORS.c5xx }} />
            5xx Server ({totals.c5})
          </span>
        </div>

        {hovered && (
          <div className="mono" style={{ fontSize: 11.5, color: "var(--eh-ink)", background: "var(--eh-bg-subtle)", padding: "3px 8px", borderRadius: 8, border: "1px solid var(--eh-border-soft)" }}>
            {formatTime(hovered.minute)} · 2xx: {hovered.count2xx || 0} · 4xx: {hovered.count4xx || 0} · 5xx: {hovered.count5xx || 0}
          </div>
        )}
      </div>
    </div>
  )
}

export function SimpleBarChart({ items = [], labelKey = "hour", valueKey = "count", color = "#EA580C" }) {
  if (!items.length) {
    return <div style={{ color: "var(--eh-ink-muted)", fontSize: 13 }}>No data recorded yet.</div>
  }
  const maxVal = Math.max(1, ...items.map((i) => Number(i[valueKey]) || 0))
  return (
    <div style={{ display: "flex", alignItems: "flex-end", gap: 6, height: 120, paddingTop: 10 }}>
      {items.map((item, idx) => {
        const val = Number(item[valueKey]) || 0
        const pct = Math.max(4, Math.round((val / maxVal) * 100))
        const label = String(item[labelKey] || "").slice(11, 16) || String(item[labelKey] || idx)
        return (
          <div key={idx} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }}>
            <div style={{ fontSize: 10.5, fontWeight: 700, color: "var(--eh-ink-muted)" }}>{val}</div>
            <div style={{ width: "100%", height: 80, display: "flex", alignItems: "flex-end" }}>
              <div
                style={{
                  width: "100%",
                  height: `${pct}%`,
                  background: `linear-gradient(180deg, #FF7A1A 0%, ${color} 100%)`,
                  borderRadius: "6px 6px 2px 2px"
                }}
                title={`${label}: ${val}`}
              />
            </div>
            <div style={{ fontSize: 10, color: "var(--eh-ink-faint)" }}>{label}</div>
          </div>
        )
      })}
    </div>
  )
}
