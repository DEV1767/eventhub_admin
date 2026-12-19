import React from "react"
import { Navigate, Route, Routes } from "react-router-dom"
import { AdminAuthProvider, useAdminAuth } from "./context/AdminAuthContext"
import AdminLayout from "./components/AdminLayout"
import AdminLoginPage from "./pages/AdminLoginPage"
import OverviewPage from "./pages/OverviewPage"
import EndpointsPage from "./pages/EndpointsPage"
import ErrorsPage from "./pages/ErrorsPage"
import TracePage from "./pages/TracePage"
import LogsPage from "./pages/LogsPage"
import EmailsPage from "./pages/EmailsPage"
import AuditPage from "./pages/AuditPage"
import RecordsPage from "./pages/RecordsPage"
import RecordDetailPage from "./pages/RecordDetailPage"
import TrashPage from "./pages/TrashPage"
import LiveOpsPage from "./pages/LiveOpsPage"
import AiLogsPage from "./pages/AiLogsPage"
import WalletMonitorPage from "./pages/WalletMonitorPage"
import InquiriesPage from "./pages/InquiriesPage"
import ServerLoadPage from "./pages/ServerLoadPage"
import IssueReportsPage from "./pages/IssueReportsPage"

function RequireAdminAuth({ children }) {
  const { admin, loading } = useAdminAuth()
  if (loading) {
    return (
      <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "var(--eh-bg)" }}>
        <div className="eh-card">Checking admin session...</div>
      </div>
    )
  }
  if (!admin) return <Navigate to="/admin/login" replace />
  return children
}

export default function App() {
  return (
    <AdminAuthProvider>
      <Routes>
        <Route path="/admin/login" element={<AdminLoginPage />} />
        <Route
          path="/admin"
          element={
            <RequireAdminAuth>
              <AdminLayout />
            </RequireAdminAuth>
          }
        >
          <Route index element={<Navigate to="/admin/overview" replace />} />
          <Route path="overview" element={<OverviewPage />} />
          <Route path="ops" element={<LiveOpsPage />} />
          <Route path="server-load" element={<ServerLoadPage />} />
          <Route path="endpoints" element={<EndpointsPage />} />
          <Route path="error-groups" element={<ErrorsPage />} />
          <Route path="issues" element={<IssueReportsPage />} />
          <Route path="trace" element={<TracePage />} />
          <Route path="trace/:requestId" element={<TracePage />} />
          <Route path="logs" element={<LogsPage key="app-logs" scope="app" title="Main App Logs" />} />
          <Route path="admin-logs" element={<LogsPage key="admin-logs" scope="admin" title="Admin Request Logs" />} />
          <Route path="emails" element={<EmailsPage />} />
          <Route path="ai-logs" element={<AiLogsPage />} />
          <Route path="wallet-monitor" element={<WalletMonitorPage />} />
          <Route path="inquiries" element={<InquiriesPage />} />
          <Route path="book-calls" element={<InquiriesPage defaultTypeFilter="book_call" />} />
          <Route path="book-call" element={<InquiriesPage defaultTypeFilter="book_call" />} />
          <Route path="audit" element={<AuditPage />} />
          <Route path="manage/:type" element={<RecordsPage />} />
          <Route path="records/:type/:id" element={<RecordDetailPage />} />
          <Route path="trash" element={<TrashPage />} />
        </Route>
        <Route path="*" element={<Navigate to="/admin/overview" replace />} />
      </Routes>
    </AdminAuthProvider>
  )
}
