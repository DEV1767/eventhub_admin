import React, { useState } from "react"
import { useNavigate } from "react-router-dom"
import { Lock, ShieldCheck } from "lucide-react"
import { useAdminAuth } from "../context/AdminAuthContext"

export default function AdminLoginPage() {
  const { login, sessionExpired } = useAdminAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")

  const handleSubmit = async (e) => {
    e.preventDefault()
    setLoading(true)
    setError("")
    try {
      await login(email.trim(), password)
      navigate("/admin/overview", { replace: true })
    } catch (err) {
      setError(err?.response?.data?.message || "Invalid credentials")
    } finally {
      setLoading(false)
    }
  }

  return (
    <div
      style={{
        minHeight: "100vh",
        background: "var(--eh-bg)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 20
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: 430,
          background: "#fff",
          border: "1px solid var(--eh-border)",
          borderRadius: 20,
          overflow: "hidden",
          boxShadow: "var(--eh-shadow)"
        }}
      >
        <div className="eh-brand-header" style={{ padding: "26px 28px" }}>
          <div className="eh-brand-logo" style={{ width: 46, height: 46, fontSize: 20 }}>EH</div>
          <div>
            <div style={{ fontSize: 21, fontWeight: 800, letterSpacing: "-0.02em" }}>EventHub</div>
            <div style={{ fontSize: 11.5, opacity: 0.9, fontWeight: 700, letterSpacing: "0.06em" }}>
              ADMIN CONTROL CENTER
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmit} style={{ padding: "26px 28px", display: "flex", flexDirection: "column", gap: 16 }}>
          <div>
            <h1 style={{ margin: 0, fontSize: 20, fontWeight: 800 }}>Admin Sign In</h1>
            <p style={{ margin: "4px 0 0", fontSize: 13, color: "var(--eh-ink-muted)" }}>
              Server-side session with CSRF protection and OTP step-up verification.
            </p>
          </div>

          {sessionExpired && (
            <div className="eh-alert eh-alert-warn">
              Your admin session expired due to inactivity or sign-out. Please sign in again.
            </div>
          )}

          {error && <div className="eh-alert eh-alert-danger">{error}</div>}

          <div>
            <label style={{ display: "block", fontSize: 12.5, fontWeight: 700, marginBottom: 6 }}>
              Admin Email
            </label>
            <input
              type="email"
              className="eh-input"
              required
              placeholder="admin@college.edu"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <div>
            <label style={{ display: "block", fontSize: 12.5, fontWeight: 700, marginBottom: 6 }}>
              Password
            </label>
            <input
              type="password"
              className="eh-input"
              required
              placeholder="••••••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          <button type="submit" className="eh-btn eh-btn-primary" style={{ padding: "12px 16px" }} disabled={loading}>
            <Lock size={16} />
            {loading ? "Signing In..." : "Sign In to Control Center"}
          </button>

          <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: "var(--eh-ink-faint)", justifyContent: "center" }}>
            <ShieldCheck size={14} color="#EA580C" /> Protected by Redis session &amp; rate limiting
          </div>
        </form>
      </div>
    </div>
  )
}
