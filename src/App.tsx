import type { ReactNode } from "react";
import { BrowserRouter, Link, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { Activity, FileText, QrCode } from "lucide-react";
import { AdminLayout } from "./layouts/AdminLayout";
import { AuthProvider, useAuth } from "./lib/auth";
import { CompaniesPage } from "./pages/CompaniesPage";
import { CompanyDetailPage } from "./pages/CompanyDetailPage";
import { DashboardPage } from "./pages/DashboardPage";
import { LoginPage } from "./pages/LoginPage";
import { PlaceholderPage } from "./pages/PlaceholderPage";
import { SignupPage } from "./pages/SignupPage";
import { SuspiciousReportsPage } from "./pages/SuspiciousReportsPage";

function RequireAuth({ children }: { children: ReactNode }) {
  const { admin } = useAuth();
  const location = useLocation();
  if (!admin) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  return <>{children}</>;
}

function NotFound() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-2 text-center">
      <p className="text-5xl font-bold text-text">404</p>
      <p className="text-sm text-text-muted">This page doesn't exist.</p>
      <Link to="/" className="mt-2 text-sm font-semibold text-brand-dark hover:underline">
        Back to Overview
      </Link>
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/signup" element={<SignupPage />} />
          <Route
            element={
              <RequireAuth>
                <AdminLayout />
              </RequireAuth>
            }
          >
            <Route index element={<DashboardPage />} />
            <Route path="companies" element={<CompaniesPage />} />
            <Route path="companies/:brandId" element={<CompanyDetailPage />} />
            <Route
              path="qr-codes"
              element={<PlaceholderPage eyebrow="Labels" title="QR Codes" description="Generate, download and revoke QR label batches." icon={QrCode} />}
            />
            <Route
              path="scan-activity"
              element={<PlaceholderPage eyebrow="Verification" title="Scan Activity" description="Every product verification scan across the platform." icon={Activity} />}
            />
            <Route path="suspicious-reports" element={<SuspiciousReportsPage />} />
            <Route
              path="audit-log"
              element={<PlaceholderPage eyebrow="Compliance" title="Audit Log" description="Who did what, and when, across the admin panel." icon={FileText} />}
            />
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
