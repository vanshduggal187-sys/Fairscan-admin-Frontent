import { useState, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import clsx from "clsx";
import { Check, Clock, FileText, IdCard, LogOut, Mail, Phone, ShieldCheck, User, X, type LucideIcon } from "lucide-react";
import { Button, Card } from "../components/ui";
import { PageHeader } from "../layouts/AdminLayout";
import { canTriageAlerts } from "../lib/alerts";
import { canReadAuditLog } from "../lib/auditLogs";
import { adminDisplayName, adminInitials, canManage, roleLabel, useAuth, type AdminProfile } from "../lib/auth";
import { formatIst } from "../lib/format";
import { canSeeScanDetail } from "../lib/scans";

/** What each part of the panel lets this admin do. The same checks the pages use, so the list can't drift. */
const ACCESS: { label: string; allowed: (admin: AdminProfile) => boolean }[] = [
  { label: "See dashboards, companies, scans and suspicious reports", allowed: () => true },
  { label: "Onboard companies, add products and batches, generate QR labels", allowed: canManage },
  { label: "Open a scan's details (IP address, device, location)", allowed: canSeeScanDetail },
  { label: "Change the status of suspicious reports", allowed: canTriageAlerts },
  { label: "Read the audit log", allowed: canReadAuditLog },
];

const STATUS_TONE: Record<string, string> = {
  ACTIVE: "bg-success-bg text-success",
  INVITED: "bg-info-bg text-info",
  SUSPENDED: "bg-danger-bg text-danger",
  DISABLED: "bg-danger-bg text-danger",
};

export function ProfilePage() {
  const { admin, sessionEndsAt, logout } = useAuth();
  const navigate = useNavigate();
  const [signingOut, setSigningOut] = useState(false);

  if (!admin) return null; // RequireAuth sends a signed-out visitor to /login

  const signOut = async () => {
    setSigningOut(true);
    await logout();
    navigate("/login", { replace: true });
  };

  const signOutButton = (
    <Button variant="outline" onClick={signOut} disabled={signingOut} className="border-danger/40 text-danger hover:bg-danger-bg">
      <LogOut className="h-4 w-4" />
      {signingOut ? "Signing out..." : "Sign out"}
    </Button>
  );

  return (
    <>
      <PageHeader eyebrow="Account" title="My Profile" description="Your details, what your role can do, and this sign-in." actions={signOutButton} />

      <Card className="mb-5 flex flex-wrap items-center gap-5 p-5">
        <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-sidebar text-xl font-semibold text-white" aria-hidden>
          {adminInitials(admin)}
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="break-words text-xl font-bold text-text">{adminDisplayName(admin)}</h2>
          <p className="break-all text-sm text-text-muted">{admin.email}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <span className="rounded-md bg-brand-soft px-2 py-0.5 text-xs font-semibold text-brand-dark">{roleLabel(admin.role)}</span>
            <span className={clsx("rounded-md px-2 py-0.5 text-xs font-semibold", STATUS_TONE[admin.status] ?? "bg-surface-muted text-text")}>
              {roleLabel(admin.status)}
            </span>
          </div>
        </div>
      </Card>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="p-5">
          <SectionTitle icon={User}>Personal details</SectionTitle>
          <dl className="divide-y divide-border">
            <Row icon={User} label="First name">{admin.first_name}</Row>
            <Row icon={User} label="Last name">{admin.last_name}</Row>
            <Row icon={Mail} label="Email">
              <span className="break-all">{admin.email}</span>
            </Row>
            <Row icon={Phone} label="Phone">{admin.phone_number}</Row>
            <Row icon={Clock} label="Member since">{formatIst(admin.created_at)}</Row>
            <Row icon={IdCard} label="Admin ID">
              <span className="break-all font-mono text-xs">{admin.platform_admin_id}</span>
            </Row>
          </dl>
          <p className="mt-4 text-xs text-text-muted">To change your name, phone number or role, ask a super admin.</p>
        </Card>

        <div className="space-y-5">
          <Card className="p-5">
            <SectionTitle icon={ShieldCheck}>What your role can do</SectionTitle>
            <ul className="space-y-2.5">
              {ACCESS.map(({ label, allowed }) => {
                const ok = allowed(admin);
                return (
                  <li key={label} className="flex items-start gap-2.5 text-sm">
                    <span
                      className={clsx("mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full", ok ? "bg-success-bg text-success" : "bg-surface-muted text-text-soft")}
                      aria-hidden
                    >
                      {ok ? <Check className="h-3.5 w-3.5" /> : <X className="h-3.5 w-3.5" />}
                    </span>
                    <span className={ok ? "text-text" : "text-text-muted"}>
                      {label}
                      {ok && <span className="sr-only">: allowed</span>}
                      {!ok && <span className="ml-1.5 text-xs text-text-soft">Not allowed</span>}
                    </span>
                  </li>
                );
              })}
            </ul>
          </Card>

          <Card className="p-5">
            <SectionTitle icon={Clock}>This sign-in</SectionTitle>
            <p className="text-sm text-text">
              {sessionEndsAt ? (
                <>
                  Signed in until <span className="font-semibold">{formatIst(new Date(sessionEndsAt).toISOString())}</span>. After that you'll need to sign in again.
                </>
              ) : (
                "Signed in."
              )}
            </p>
            <p className="mt-1 text-xs text-text-muted">On a shared computer, sign out when you're done.</p>
            <div className="mt-4 flex flex-wrap gap-2">
              {signOutButton}
              {canReadAuditLog(admin) && (
                <Link
                  to={`/audit-log?actor_type=PLATFORM_ADMIN&actor_id=${encodeURIComponent(admin.platform_admin_id)}`}
                  className="inline-flex items-center gap-2 rounded-xl border border-border px-4 py-2.5 text-sm font-semibold text-text hover:bg-surface-muted"
                >
                  <FileText className="h-4 w-4" /> My activity
                </Link>
              )}
            </div>
          </Card>
        </div>
      </div>
    </>
  );
}

function SectionTitle({ icon: Icon, children }: { icon: LucideIcon; children: ReactNode }) {
  return (
    <h2 className="mb-3 flex items-center gap-2 text-base font-bold text-text">
      <Icon className="h-[18px] w-[18px] text-text-muted" strokeWidth={1.8} />
      {children}
    </h2>
  );
}

function Row({ icon: Icon, label, children }: { icon: LucideIcon; label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[minmax(0,9rem)_1fr] items-start gap-3 py-2.5 text-sm first:pt-0 last:pb-0">
      <dt className="flex items-center gap-2 text-text-muted">
        <Icon className="h-4 w-4 shrink-0" strokeWidth={1.8} aria-hidden />
        {label}
      </dt>
      <dd className="min-w-0 text-text">{children || <span className="text-text-soft">Not given</span>}</dd>
    </div>
  );
}
