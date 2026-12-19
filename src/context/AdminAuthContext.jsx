import React, { createContext, useContext, useEffect, useState, useCallback } from "react"
import adminApi, { setAdminCsrfToken, setAdminSessionToken, setSessionExpiredHandler } from "../api/adminApi"

const AdminAuthContext = createContext(null)

export function AdminAuthProvider({ children }) {
  const [admin, setAdmin] = useState(null)
  const [loading, setLoading] = useState(true)
  const [sessionExpired, setSessionExpired] = useState(false)
  const [manualMode, setManualModeState] = useState(() => {
    try {
      const saved = localStorage.getItem("eh_admin_manual_mode")
      return saved === null ? true : saved === "true"
    } catch {
      return true
    }
  })

  const setManualMode = useCallback((next) => {
    const val = Boolean(next)
    setManualModeState(val)
    try {
      localStorage.setItem("eh_admin_manual_mode", String(val))
    } catch {
      // ignore storage errors
    }
  }, [])

  const toggleManualMode = useCallback(() => {
    setManualModeState((prev) => {
      const next = !prev
      try {
        localStorage.setItem("eh_admin_manual_mode", String(next))
      } catch {
        // ignore
      }
      return next
    })
  }, [])

  const checkSession = useCallback(async () => {
    setLoading(true)
    try {
      const res = await adminApi.get("/auth/me")
      const { admin: adminUser, csrfToken } = res.data?.data || {}
      setAdmin(adminUser || null)
      setAdminCsrfToken(csrfToken || null)
      setSessionExpired(false)
    } catch {
      setAdmin(null)
      setAdminCsrfToken(null)
      setAdminSessionToken(null)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    setSessionExpiredHandler(() => {
      setAdmin(null)
      setSessionExpired(true)
    })
    checkSession()
  }, [checkSession])

  const login = async (email, password) => {
    const res = await adminApi.post("/auth/login", { email, password })
    const { admin: adminUser, csrfToken, sessionToken } = res.data?.data || {}
    setAdminSessionToken(sessionToken || null)
    setAdminCsrfToken(csrfToken || null)
    setAdmin(adminUser || null)
    setSessionExpired(false)
    return adminUser
  }

  const logout = async () => {
    try {
      await adminApi.post("/auth/logout")
    } finally {
      setAdminSessionToken(null)
      setAdminCsrfToken(null)
      setAdmin(null)
    }
  }

  return (
    <AdminAuthContext.Provider
      value={{
        admin,
        loading,
        sessionExpired,
        setSessionExpired,
        manualMode,
        setManualMode,
        toggleManualMode,
        login,
        logout,
        refreshSession: checkSession
      }}
    >
      {children}
    </AdminAuthContext.Provider>
  )
}

export const useAdminAuth = () => {
  const ctx = useContext(AdminAuthContext)
  if (!ctx) throw new Error("useAdminAuth must be used inside AdminAuthProvider")
  return ctx
}
