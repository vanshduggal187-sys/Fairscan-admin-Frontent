import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import clsx from "clsx";
import {
  Activity,
  Bell,
  Building2,
  ChevronDown,
  FileText,
  House,
  LogOut,
  Menu,
  QrCode,
  Search,
  ShieldAlert,
  ShieldCheck,
  UserRound,
  X,
  type LucideIcon,
} from "lucide-react";
import { ErrorBoundary } from "../components/ErrorBoundary";
import { Logo, LogoMark } from "../components/ui";
import { adminDisplayName, adminInitials, roleLabel, useAuth } from "../lib/auth";

interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  /** Shown only to these roles; every role when left out. */
  roles?: string[];
}

export const NAV_ITEMS: NavItem[] = [
  { to: "/", label: "Overview", icon: House },
  { to: "/companies", label: "Companies", icon: Building2 },
  { to: "/qr-codes", label: "QR Codes", icon: QrCode },
  { to: "/scan-activity", label: "Scan Activity", icon: Activity },
  { to: "/suspicious-reports", label: "Suspicious Reports", icon: ShieldAlert },
  { to: "/audit-log", label: "Audit Log", icon: FileText, roles: ["SUPER_ADMIN"] }, // the API answers 403 to every other role
];

function Sidebar({ collapsed, onNavigate }: { collapsed: boolean; onNavigate?: () => void }) {
  const { admin } = useAuth();
  const items = NAV_ITEMS.filter((item) => !item.roles || (admin && item.roles.includes(admin.role)));
  return (
    <div className="flex h-full flex-col bg-sidebar text-white">
      <div className={clsx("flex h-[88px] items-center", collapsed ? "justify-center px-3" : "px-6")}>
        {collapsed ? (
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand/20 text-brand-light">
            <LogoMark className="h-7 w-7" />
          </div>
        ) : (
          <Logo />
        )}
      </div>

      <nav className={clsx("flex-1 space-y-1 overflow-y-auto pt-2", collapsed ? "px-2" : "px-3")} aria-label="Main">
        {items.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === "/"}
            onClick={onNavigate}
            title={collapsed ? label : undefined}
            className={({ isActive }) =>
              clsx(
                "flex items-center gap-3 rounded-xl text-[15px] font-medium transition-colors",
                collapsed ? "justify-center px-0 py-3" : "px-4 py-3",
                isActive ? "bg-brand text-white shadow-[0_6px_16px_rgba(29,122,100,0.35)]" : "text-white/75 hover:bg-sidebar-hover hover:text-white",
              )
            }
          >
            <Icon className="h-5 w-5 shrink-0" strokeWidth={1.8} />
            {!collapsed && <span className="truncate">{label}</span>}
          </NavLink>
        ))}
        <div className={clsx("!mt-5 border-t border-sidebar-border", collapsed ? "mx-2" : "mx-3")} />
      </nav>

      {!collapsed && (
        <div className="m-4 flex items-center gap-3 rounded-xl border border-sidebar-border bg-white/[0.03] p-4">
          <ShieldCheck className="h-7 w-7 shrink-0 text-white/70" strokeWidth={1.6} />
          <p className="text-xs leading-snug text-white/75">Product Authentication &amp; Duplicate Detection</p>
        </div>
      )}
    </div>
  );
}

function ProfileMenu() {
  const { admin, logout } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!admin) return null;

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        className="flex items-center gap-3 rounded-xl px-2 py-1.5 transition-colors hover:bg-surface-muted"
      >
        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-sidebar text-sm font-semibold text-white">
          {adminInitials(admin)}
        </span>
        <span className="hidden text-left leading-tight md:block">
          <span className="block max-w-[180px] truncate text-sm font-semibold text-text">{adminDisplayName(admin)}</span>
          <span className="block text-xs text-text-muted">{roleLabel(admin.role)}</span>
        </span>
        <ChevronDown className="hidden h-4 w-4 text-text-muted md:block" />
      </button>

      {open && (
        <div role="menu" className="absolute right-0 z-30 mt-2 w-64 rounded-xl border border-border bg-surface p-1.5 shadow-[0_12px_32px_rgba(22,36,46,0.14)]">
          <div className="border-b border-border px-3 pb-3 pt-2">
            <p className="truncate text-sm font-semibold text-text">{adminDisplayName(admin)}</p>
            <p className="truncate text-xs text-text-muted">{admin.email}</p>
            <span className="mt-2 inline-block rounded-md bg-brand-soft px-2 py-0.5 text-[11px] font-semibold text-brand-dark">
              {roleLabel(admin.role)}
            </span>
          </div>
          <Link
            to="/profile"
            role="menuitem"
            onClick={() => setOpen(false)}
            className="mt-1 flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-text hover:bg-surface-muted"
          >
            <UserRound className="h-4 w-4 text-text-muted" />
            My profile
          </Link>
          <button
            type="button"
            role="menuitem"
            onClick={async () => {
              setOpen(false);
              await logout();
              navigate("/login", { replace: true });
            }}
            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-danger hover:bg-danger-bg"
          >
            <LogOut className="h-4 w-4" />
            Sign out
          </button>
        </div>
      )}
    </div>
  );
}

export function AdminLayout() {
  const [collapsed, setCollapsed] = useState(false); // desktop: icon-only sidebar
  const [mobileOpen, setMobileOpen] = useState(false); // small screens: drawer
  const location = useLocation();

  useEffect(() => setMobileOpen(false), [location.pathname]);

  return (
    <div className="flex min-h-dvh bg-bg">
      {/* Desktop sidebar */}
      <aside className={clsx("hidden shrink-0 bg-sidebar transition-[width] duration-200 lg:block", collapsed ? "w-[84px]" : "w-[248px]")}>
        <div className="sticky top-0 h-dvh">
          <Sidebar collapsed={collapsed} />
        </div>
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-black/40" onClick={() => setMobileOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-[260px] shadow-xl">
            <Sidebar collapsed={false} onNavigate={() => setMobileOpen(false)} />
            <button
              type="button"
              aria-label="Close menu"
              onClick={() => setMobileOpen(false)}
              className="absolute right-3 top-3 rounded-lg p-1.5 text-white/70 hover:bg-white/10 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-[68px] items-center gap-3 border-b border-border bg-surface/95 px-4 backdrop-blur sm:px-6">
          <button
            type="button"
            aria-label="Toggle menu"
            onClick={() => (window.matchMedia("(min-width: 1024px)").matches ? setCollapsed((c) => !c) : setMobileOpen(true))}
            className="rounded-lg p-2 text-text hover:bg-surface-muted"
          >
            <Menu className="h-5 w-5" />
          </button>

          <div className="ml-auto flex items-center gap-2 sm:gap-4">
            <label className="relative hidden md:block">
              <span className="sr-only">Search</span>
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted" />
              <input
                type="search"
                placeholder="Search company, batch, QR code..."
                className="w-[280px] rounded-xl border border-border bg-bg py-2.5 pl-10 pr-3 text-sm placeholder:text-text-soft focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20 xl:w-[320px]"
              />
            </label>
            <Link
              to="/suspicious-reports"
              aria-label="Suspicious reports"
              className="relative rounded-lg p-2 text-text hover:bg-surface-muted"
            >
              <Bell className="h-5 w-5" strokeWidth={1.8} />
              <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-brand ring-2 ring-surface" />
            </Link>
            <div className="hidden h-8 w-px bg-border sm:block" />
            <ProfileMenu />
          </div>
        </header>

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-7">
          {/* One page crashing never takes the sidebar with it; moving to another page clears the error. */}
          <ErrorBoundary resetKeys={[location.pathname]} what="this page">
            <Outlet />
          </ErrorBoundary>
        </main>
      </div>
    </div>
  );
}

/** Page header in the mockup's style: small eyebrow, big title, description, optional actions. */
export function PageHeader({ eyebrow, title, description, actions }: { eyebrow: string; title: string; description: string; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.08em] text-text-muted">{eyebrow}</p>
        <h1 className="mt-1 text-2xl font-bold text-text sm:text-[28px]">{title}</h1>
        <p className="mt-1 text-sm text-text-muted sm:text-[15px]">{description}</p>
      </div>
      {actions}
    </div>
  );
}
