import React, { useEffect, useState } from "react"
import { ShieldAlert, KeyRound, Clock, RefreshCw, X } from "lucide-react"
import adminApi from "../api/adminApi"

export default function StepUpModal({ open, action, target, summary, onClose, onVerified }) {
  const [mode, setMode] = useState("pin")
  const [stepUpId, setStepUpId] = useState("")
  const [actionSummary, setActionSummary] = useState(summary || "")
  const [code, setCode] = useState("")
  const [expiresAt, setExpiresAt] = useState(null)
  const [secondsLeft, setSecondsLeft] = useState(0)
  const [resendCooldown, setResendCooldown] = useState(0)
  const [attemptsLeft, setAttemptsLeft] = useState(5)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")

  const requestStepUp = async (requestedMode = "auto") => {
    setLoading(true)
    setError("")
    try {
      const res = await adminApi.post("/stepup/request", { action, target, mode: requestedMode })
      const data = res.data?.data || {}
      const resolvedMode = data.mode === "pin" ? "pin" : "otp"
      setMode(resolvedMode)
      setStepUpId(data.stepUpId || "")
      setActionSummary(data.summary || summary || action)
      if (resolvedMode === "pin") {
        setExpiresAt(null)
        setSecondsLeft(0)
        setAttemptsLeft(5)
        setResendCooldown(0)
      } else {
        setExpiresAt(data.expiresAt ? new Date(data.expiresAt).getTime() : Date.now() + 300000)
        setAttemptsLeft(3)
        setResendCooldown(30)
      }
      setCode("")
    } catch (err) {
      setError(err?.response?.data?.message || "Failed to initiate verification")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (!open) return
    setActionSummary(summary || action)
    requestStepUp("auto")
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, action, JSON.stringify(target)])

  useEffect(() => {
    if (!open || mode !== "otp") return
    const timer = setInterval(() => {
      if (expiresAt) {
        setSecondsLeft(Math.max(0, Math.floor((expiresAt - Date.now()) / 1000)))
      }
      setResendCooldown((prev) => Math.max(0, prev - 1))
    }, 1000)
    return () => clearInterval(timer)
  }, [open, mode, expiresAt])

  if (!open) return null

  const handleVerify = async (e) => {
    e.preventDefault()
    const clean = code.trim()
    if (mode === "pin") {
      if (!/^\d{4,8}$/.test(clean)) {
        setError("Enter your 4-8 digit Admin Security PIN")
        return
      }
    } else if (!/^\d{6}$/.test(clean)) {
      setError("Enter the 6-digit OTP code from your email")
      return
    }
    setLoading(true)
    setError("")
    try {
      const payload = mode === "pin" ? { action, target, pin: clean } : { stepUpId, code: clean }
      const res = await adminApi.post("/stepup/verify", payload)
      const token = res.data?.data?.stepUpToken
      if (!token) throw new Error("Missing step-up token in response")
      onVerified(token)
    } catch (err) {
      const msg = err?.response?.data?.message || (mode === "pin" ? "Invalid PIN" : "Invalid OTP code")
      setError(msg)
      setAttemptsLeft((prev) => Math.max(0, prev - 1))
    } finally {
      setLoading(false)
    }
  }

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, "0")
  const ss = String(secondsLeft % 60).padStart(2, "0")

  return (
    <div className="eh-modal-backdrop" role="dialog" aria-modal="true">
      <div className="eh-modal">
        <div className="eh-modal-head">
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <ShieldAlert size={20} />
            <div>
              <div style={{ fontWeight: 800, fontSize: 15 }}>Step-Up Verification Required</div>
              <div style={{ fontSize: 11.5, opacity: 0.9 }}>{action}</div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{ background: "transparent", border: "none", color: "#fff", cursor: "pointer" }}
            aria-label="Close"
          >
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleVerify} className="eh-modal-body">
          <div
            style={{
              background: "var(--eh-bg-subtle)",
              border: "1px solid var(--eh-border-soft)",
              borderRadius: 12,
              padding: 12,
              fontSize: 13
            }}
          >
            <div style={{ fontWeight: 700, color: "var(--eh-ink)", marginBottom: 4 }}>
              Action Summary
            </div>
            <div style={{ color: "var(--eh-ink-body)" }}>{actionSummary}</div>
          </div>

          {error && <div className="eh-alert eh-alert-danger">{error}</div>}

          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12.5, color: "var(--eh-ink-muted)" }}>
            {mode === "pin" ? (
              <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
                <KeyRound size={14} /> Quick PIN mode <strong>(no email sent)</strong>
              </span>
            ) : (
              <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
                <Clock size={14} /> Expires in <strong className="mono">{mm}:{ss}</strong>
              </span>
            )}
            <span>Attempts left: <strong>{attemptsLeft}</strong></span>
          </div>

          <div>
            <label style={{ display: "block", fontSize: 12.5, fontWeight: 700, marginBottom: 6 }}>
              {mode === "pin" ? "Admin Security PIN" : "6-Digit OTP Code"}
            </label>
            <input
              type={mode === "pin" ? "password" : "text"}
              className="eh-input mono"
              style={{ fontSize: 22, letterSpacing: "0.35em", textAlign: "center", fontWeight: 800 }}
              maxLength={mode === "pin" ? 8 : 6}
              inputMode="numeric"
              placeholder={mode === "pin" ? "••••" : "000000"}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
              autoFocus
            />
          </div>

          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
            {mode === "pin" ? (
              <button
                type="button"
                className="eh-btn eh-btn-secondary eh-btn-sm"
                disabled={loading}
                onClick={() => requestStepUp("otp")}
              >
                Use Email OTP Instead
              </button>
            ) : (
              <button
                type="button"
                className="eh-btn eh-btn-secondary eh-btn-sm"
                disabled={loading || resendCooldown > 0}
                onClick={() => requestStepUp("otp")}
              >
                <RefreshCw size={13} />
                {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : "Resend OTP"}
              </button>
            )}

            <div style={{ display: "flex", gap: 8 }}>
              <button type="button" className="eh-btn eh-btn-secondary" onClick={onClose}>
                Cancel
              </button>
              <button
                type="submit"
                className="eh-btn eh-btn-primary"
                disabled={loading || (mode === "otp" && secondsLeft === 0)}
              >
                <KeyRound size={15} />
                {loading ? "Verifying..." : "Verify & Continue"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  )
}
