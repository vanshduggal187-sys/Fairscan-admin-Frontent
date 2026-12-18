import type { ReactNode } from "react";
import { Logo } from "./ui";

/** Split-screen frame shared by sign-in and sign-up: brand panel on the left, form on the right. */
export function AuthLayout({ title, subtitle, children, footer }: { title: string; subtitle?: string; children: ReactNode; footer?: ReactNode }) {
  const year = new Date().getFullYear();
  return (
    <div className="flex min-h-dvh bg-bg">
      {/* Brand panel, large screens */}
      <aside className="relative hidden w-[44%] flex-col justify-between overflow-hidden bg-sidebar p-10 text-white lg:flex">
        <Logo />
        <div className="relative z-10">
          <p className="text-4xl font-bold leading-tight text-white">
            Scan
            <br />
            Verify
            <br />
            <span className="text-brand-light">Trust</span>
          </p>
          <p className="mt-4 max-w-sm text-sm text-white/60">
            Product authentication and duplicate detection for every brand. Manage companies, QR codes and suspicious
            scans from one trusted admin workspace.
          </p>
        </div>
        <p className="relative z-10 text-xs text-white/40">© {year} FairScans. All rights reserved.</p>
        <div className="pointer-events-none absolute -bottom-24 -right-24 h-72 w-72 rounded-full bg-brand/15" />
        <div className="pointer-events-none absolute -left-10 -top-16 h-56 w-56 rounded-full bg-brand/5" />
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Brand band, small screens */}
        <div className="relative overflow-hidden bg-sidebar px-6 pb-20 pt-10 text-white sm:px-10 sm:pb-28 sm:pt-16 lg:hidden">
          <div className="relative z-10 mx-auto flex max-w-md flex-col gap-6">
            <Logo />
            <p className="text-2xl font-bold leading-snug sm:text-3xl">
              Scan · Verify · <span className="text-brand-light">Trust</span>
            </p>
          </div>
          <div className="pointer-events-none absolute -bottom-20 -right-16 h-56 w-56 rounded-full bg-brand/15" />
          <div className="pointer-events-none absolute -left-10 -top-12 h-40 w-40 rounded-full bg-brand/5" />
        </div>

        <main className="-mt-12 flex flex-1 justify-center px-4 pb-10 sm:-mt-20 sm:px-6 lg:mt-0 lg:items-center lg:py-12">
          <div className="relative z-10 h-fit w-full max-w-md rounded-2xl border border-border bg-surface p-6 shadow-[0_12px_32px_rgba(22,36,46,0.12)] sm:p-8 lg:max-w-sm lg:border-0 lg:bg-transparent lg:p-0 lg:shadow-none">
            <h1 className="text-2xl font-bold text-text">{title}</h1>
            {subtitle && <p className="mt-1.5 text-sm text-text-muted">{subtitle}</p>}
            <div className="mt-6 sm:mt-8">{children}</div>
            {footer && <div className="mt-6 text-center text-sm text-text-muted">{footer}</div>}
          </div>
        </main>
        <p className="pb-6 text-center text-xs text-text-soft lg:hidden">© {year} FairScans. All rights reserved.</p>
      </div>
    </div>
  );
}
