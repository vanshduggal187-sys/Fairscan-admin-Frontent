import { defineConfig, loadEnv, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// The deployed FairScan backend (Render). Set VITE_API_PROXY_TARGET=http://localhost:8000 in .env
// to work against a backend running on this machine instead.
const DEPLOYED_API = "https://fairscanbackend.onrender.com";

/**
 * Strict Content Security Policy for production builds. Admin tokens live in localStorage, so the
 * page must not run scripts from anywhere but its own files, nor send data anywhere but the API.
 * Build only: the dev server needs inline scripts for hot reload.
 */
function contentSecurityPolicy(apiBaseUrl: string | undefined): Plugin {
  let apiOrigin = "";
  try {
    apiOrigin = apiBaseUrl ? new URL(apiBaseUrl).origin : "";
  } catch {
    apiOrigin = ""; // a relative base such as /api/v1 is covered by 'self'
  }
  const policy = [
    "default-src 'self'",
    "script-src 'self'",
    `connect-src 'self'${apiOrigin ? ` ${apiOrigin}` : ""}`,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com", // inline: chart and legend style attributes
    "font-src 'self' https://fonts.gstatic.com",
    "img-src 'self' data: https:", // product image_url may be any https link
    "frame-src 'self' blob:", // the QR label PDF preview: a blob: URL made by this page
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join("; ");
  return {
    name: "fairscans-csp",
    apply: "build",
    transformIndexHtml: (html) =>
      html.replace("<meta charset=\"UTF-8\" />", `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${policy}" />`),
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  return {
    plugins: [react(), tailwindcss(), contentSecurityPolicy(env.VITE_API_BASE_URL)],
    server: {
      port: 5173,
      // In development the browser calls /api on this server and Vite forwards it to
      // the FastAPI backend, so the backend needs no CORS setting for local work.
      proxy: {
        "/api": {
          target: env.VITE_API_PROXY_TARGET || DEPLOYED_API,
          changeOrigin: true,
          secure: true,
        },
      },
    },
  };
});
