import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV !== "production";
const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "";
const apiOrigin = apiUrl.startsWith("http") ? new URL(apiUrl).origin : "";
// Set on Vercel only: proxying /api/v1 keeps the SameSite=Strict cookies first-party.
const apiProxyTarget = process.env.API_PROXY_TARGET;

// Next needs inline scripts without a nonce setup; dev also needs eval and websockets for reload.
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https: http:",
  "media-src 'self' blob: https:",
  "font-src 'self' data:",
  `connect-src 'self' https: http://*:8080 ${apiOrigin}${isDev ? " ws: http:" : ""}`,
  "frame-src 'self' https:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
];

const nextConfig: NextConfig = {
  output: "standalone",
  rewrites: async () =>
    apiProxyTarget ? [{ source: "/api/v1/:path*", destination: `${apiProxyTarget}/api/v1/:path*` }] : [],
  headers: async () => [{ source: "/:path*", headers: securityHeaders }],
  devIndicators: false,
  allowedDevOrigins: [
    "localhost",
    "127.0.0.1",
    "192.168.21.198",
    "192.168.*.*",
  ],
};

export default nextConfig;
