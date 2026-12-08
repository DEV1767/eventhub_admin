import React, { createContext, useContext, useEffect, useState, useCallback } from "react"
import adminApi, { setAdminCsrfToken, setSessionExpiredHandler } from "../api/adminApi"

const AdminAuthContext = createContext(null)

export function AdminAuthProvider({ children }) {
  const [admin, setAdmin] = useState(null)
  const [loading, setLoading] = useState(true)
  const [sessionExpired, setSessionExpired] = useState(false)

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
    const { admin: adminUser, csrfToken } = res.data?.data || {}
    setAdminCsrfToken(csrfToken || null)
    setAdmin(adminUser || null)
    setSessionExpired(false)
    return adminUser
  }

  const logout = async () => {
    try {
      await adminApi.post("/auth/logout")
    } finally {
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
