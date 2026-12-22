import axios from "axios"

const DEFAULT_PROD_BACKEND_ORIGINS = [
  "https://eventhub-lb.eventhub-campus.workers.dev"
]
const ADMIN_STICKY_ORIGIN_KEY = "eventhub_admin_backend_origin"

const cleanOrigin = (raw) =>
  String(raw || "")
    .trim()
    .replace(/\/+$/, "")
    .replace(/\/api\/v1(\/admin)?$/i, "")

const getAdminBackendPool = () => {
  const multi = (import.meta.env.VITE_API_BASE_URLS || "").trim()
  if (multi) {
    const parsed = multi.split(",").map(cleanOrigin).filter(Boolean)
    if (parsed.length > 0) return Array.from(new Set(parsed))
  }
  const single = cleanOrigin(import.meta.env.VITE_API_BASE_URL || "")
  if (single) return [single]
  if (import.meta.env.PROD) return [...DEFAULT_PROD_BACKEND_ORIGINS]
  return []
}

const getStickyAdminOrigin = () => {
  const pool = getAdminBackendPool()
  if (pool.length === 0) return ""
  if (pool.length === 1) return pool[0]
  if (typeof window !== "undefined") {
    try {
      const saved = cleanOrigin(window.localStorage.getItem(ADMIN_STICKY_ORIGIN_KEY))
      if (saved && pool.includes(saved)) return saved
      const chosen = pool[Math.floor(Math.random() * pool.length)]
      window.localStorage.setItem(ADMIN_STICKY_ORIGIN_KEY, chosen)
      return chosen
    } catch {
      return pool[0]
    }
  }
  return pool[0]
}

const switchAdminFailoverOrigin = (failedBaseUrl) => {
  const pool = getAdminBackendPool()
  if (pool.length <= 1) return null
  const failedOrigin = cleanOrigin(failedBaseUrl)
  const nextOrigin = pool.find((o) => o !== failedOrigin)
  if (!nextOrigin) return null
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(ADMIN_STICKY_ORIGIN_KEY, nextOrigin)
    } catch {}
  }
  return `${nextOrigin}/api/v1/admin`
}

// Keep CSRF & session tokens only in memory / tab-scoped sessionStorage (never localStorage)
const ADMIN_SESSION_STORAGE_KEY = "eh_admin_session_token"
let inMemoryCsrfToken = null
let inMemorySessionToken = null
let onSessionExpiredCallback = null
let onStepUpRequiredCallback = null

export const setAdminCsrfToken = (token) => {
  inMemoryCsrfToken = token || null
}

export const getAdminCsrfToken = () => inMemoryCsrfToken

export const setAdminSessionToken = (token) => {
  inMemorySessionToken = token || null
  try {
    if (typeof window !== "undefined") {
      if (inMemorySessionToken) {
        window.sessionStorage.setItem(ADMIN_SESSION_STORAGE_KEY, inMemorySessionToken)
      } else {
        window.sessionStorage.removeItem(ADMIN_SESSION_STORAGE_KEY)
      }
    }
  } catch {}
}

export const getAdminSessionToken = () => {
  if (inMemorySessionToken) return inMemorySessionToken
  try {
    if (typeof window !== "undefined") {
      const saved = window.sessionStorage.getItem(ADMIN_SESSION_STORAGE_KEY)
      if (saved) {
        inMemorySessionToken = saved
        return saved
      }
    }
  } catch {}
  return null
}

export const setSessionExpiredHandler = (fn) => {
  onSessionExpiredCallback = fn
}

export const setStepUpHandler = (fn) => {
  onStepUpRequiredCallback = fn
}

const initialOrigin = getStickyAdminOrigin()
const baseURL = initialOrigin ? `${initialOrigin}/api/v1/admin` : "/api/v1/admin"

export const adminApi = axios.create({
  baseURL,
  withCredentials: true,
  headers: {
    "Content-Type": "application/json"
  }
})

adminApi.interceptors.request.use((config) => {
  const method = (config.method || "get").toUpperCase()
  const sessionToken = getAdminSessionToken()
  if (sessionToken && !config.headers["Authorization"]) {
    config.headers["Authorization"] = `Bearer ${sessionToken}`
  }
  if (!["GET", "HEAD", "OPTIONS"].includes(method) && inMemoryCsrfToken) {
    config.headers["X-CSRF-Token"] = inMemoryCsrfToken
  }
  return config
})

adminApi.interceptors.response.use(
  (response) => response,
  async (error) => {
    const status = error?.response?.status
    const config = error?.config
    const url = config?.url || ""
    const isNetworkOrGateway = !error?.response || [502, 503, 504].includes(status)
    const method = String(config?.method || "get").toUpperCase()
    const canFailover = isNetworkOrGateway && !config?._retriedFailover && (method === "GET" || url.includes("/auth/login"))

    if (canFailover) {
      const nextBaseUrl = switchAdminFailoverOrigin(config?.baseURL || adminApi.defaults.baseURL)
      if (nextBaseUrl) {
        adminApi.defaults.baseURL = nextBaseUrl
        config._retriedFailover = true
        config.baseURL = nextBaseUrl
        return adminApi.request(config)
      }
    }

    const data = error?.response?.data
    if (
      status === 403 &&
      data?.code === "STEPUP_REQUIRED" &&
      data?.action &&
      !config?._retriedStepUp &&
      !url.includes("/stepup/") &&
      typeof onStepUpRequiredCallback === "function"
    ) {
      try {
        const token = await onStepUpRequiredCallback({
          action: data.action,
          target: data.target || { type: data.action },
          summary: data.summary || data.action
        })
        if (token) {
          config._retriedStepUp = true
          config.headers = config.headers || {}
          config.headers["X-StepUp-Token"] = token
          return adminApi.request(config)
        }
      } catch {
        // User cancelled or OTP verification dismissed
      }
      return Promise.reject(error)
    }

    if (status === 401 && !url.includes("/auth/login") && typeof onSessionExpiredCallback === "function") {
      inMemoryCsrfToken = null
      setAdminSessionToken(null)
      onSessionExpiredCallback()
    }
    return Promise.reject(error)
  }
)

export default adminApi
