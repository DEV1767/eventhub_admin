import axios from "axios"

// Keep CSRF token ONLY in memory (never localStorage)
let inMemoryCsrfToken = null
let onSessionExpiredCallback = null

export const setAdminCsrfToken = (token) => {
  inMemoryCsrfToken = token || null
}

export const getAdminCsrfToken = () => inMemoryCsrfToken

export const setSessionExpiredHandler = (fn) => {
  onSessionExpiredCallback = fn
}

const baseURL = import.meta.env.VITE_API_BASE_URL
  ? `${import.meta.env.VITE_API_BASE_URL.replace(/\/$/, "")}/api/v1/admin`
  : "/api/v1/admin"

export const adminApi = axios.create({
  baseURL,
  withCredentials: true,
  headers: {
    "Content-Type": "application/json"
  }
})

adminApi.interceptors.request.use((config) => {
  const method = (config.method || "get").toUpperCase()
  if (!["GET", "HEAD", "OPTIONS"].includes(method) && inMemoryCsrfToken) {
    config.headers["X-CSRF-Token"] = inMemoryCsrfToken
  }
  return config
})

adminApi.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status
    const url = error?.config?.url || ""
    if (status === 401 && !url.includes("/auth/login") && typeof onSessionExpiredCallback === "function") {
      inMemoryCsrfToken = null
      onSessionExpiredCallback()
    }
    return Promise.reject(error)
  }
)

export default adminApi
