# Fairscan-admin-Frontent

Admin panel for FairScans: React 19 + TypeScript + Vite 7 + Tailwind CSS v4.

## Run it

```bash
npm install
npm run dev                 # http://localhost:5173
```

The panel calls the live backend at **https://fairscanbackend.onrender.com/api/v1** directly, in
development (`.env.development`) and in production builds (`.env.production`). Its CORS setting
allows `http://localhost:5173`, so run the dev server on that port. Render's free tier sleeps
when idle: the first request after a while can take up to a minute, and the screens say so.
To use a backend on this machine instead, copy `.env.example` to `.env` and uncomment its lines.

PowerShell says "running scripts is disabled"? Use `npm.cmd run dev`, or run once:
`Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`.

**Why Vite 7 and `@rollup/wasm-node`:** Windows Smart App Control blocks the native bundler
binaries of Vite 8 (Rolldown) and Rollup. `package.json` therefore pins Vite 7 and replaces
Rollup with its official WebAssembly build through `overrides`, which runs inside Node and is not
blocked. Builds are slightly slower. On machines without Smart App Control you can remove the
override (or move to Vite 8) for the native speed.

A production build (`npm run build`) uses `.env.production`, which calls
`https://fairscanbackend.onrender.com/api/v1` directly from the browser: add the admin site's origin
(for example `https://admin.fairscans.com`) to `CORS_ALLOWED_ORIGINS` in the backend's Render
environment, then serve `dist/` with a fallback to `index.html`.

## Screens

| Route | Screen | Data |
|---|---|---|
| `/login` | Sign in (split-screen layout) | `POST /admin/auth/login` |
| `/signup` | Create a staff account | `POST /admin/auth/signup` |
| `/` | Overview dashboard | KPI cards and QR status: totals of every company from `GET /admin/companies`. Scan trend and recent activity: **sample data** (`src/data/dashboard.ts`), no endpoint yet |
| `/suspicious-reports` | Fraud alerts with status / severity / type filters | `GET /admin/alerts` |
| `/companies` | Companies: search, status filter, paging, label numbers; **Add brand** | `GET /admin/companies`; *proposed* `POST /admin/companies` |
| `/companies/:brandId` | One company: details, label status, its products and customer users; **Invite user**, **Add product**, **Add batch**, **Generate QR** | `GET /admin/companies/{id}`, `GET /admin/companies/{id}/products`, `POST .../batches`; *proposed* users and product endpoints |
| `/qr-codes` | Generate QR labels: brand → product → batch → how many; then **Generate QR codes** (opens the PDF with Print) or **Download QR codes** (saves one PDF). Brands, products and batches are added on the company pages | `GET .../products/{id}/batches`, `POST /admin/code-jobs/view` and `/download`, `GET /admin/code-jobs/{id}` |
| `/scan-activity`, `/audit-log` | "Coming soon" placeholders | — |

Only Super Admin and Operations admins see the add and generate buttons; other roles get a read-only view.
Endpoints marked *proposed* are not in the backend yet: the screens are built against
[docs/admin-api-contract.md](docs/admin-api-contract.md) and say which endpoint is missing until it is deployed.

Sessions: the access token is refreshed automatically (`POST /admin/auth/refresh`) before it
expires and once after a 401. Sign out calls `POST /admin/auth/logout`. Sessions are kept in
`localStorage` and shared across tabs; refreshes are serialized across tabs with the Web Locks
API, because each refresh token works only once.

**Known risk, accepted for now:** the access and refresh tokens are in `localStorage`, which any
script running on the admin site can read. A stolen refresh token keeps working until its session
ends (about 12 hours). Production builds add a strict Content-Security-Policy (only the site's own
scripts may run; data may only go to the API) to make that hard. The full fix needs the backend:
issue the refresh token as an `HttpOnly; Secure; SameSite=Strict` cookie and keep only the
short-lived access token in memory.

## Layout

```
src/
  components/    ui.tsx (Button, Card, TextField, PasswordField, Notice, Logo), AuthLayout.tsx
  layouts/       AdminLayout.tsx: sidebar, top bar, profile menu, PageHeader
  pages/         Login, Signup, Dashboard, SuspiciousReports, Placeholder
  lib/           api.ts (fetch + error format), auth.tsx (session), format.ts (en-IN numbers, dates)
  data/          dashboard.ts: sample dashboard data, to be replaced with API calls
```

Colours live in `src/index.css` under `@theme` (`brand`, `sidebar`, `text`, ...).
