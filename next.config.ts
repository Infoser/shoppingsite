import type { NextConfig } from "next";

/**
 * Content Security Policy.
 *
 * Supabase's API and realtime endpoints are the only third-party origins the
 * app talks to. Photo uploads go straight to Supabase Storage from the
 * browser, so `blob:` is needed for the preview.
 *
 * `unsafe-eval` is required in development by React Refresh; it is omitted
 * from the production policy.
 */
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data: https://*.supabase.co",
  "font-src 'self' data:",
  "connect-src 'self' https://*.supabase.co wss://*.supabase.co",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self' https://*.supabase.co",
  "frame-ancestors 'none'",
  "upgrade-insecure-requests",
].join("; ");

/**
 * Security headers applied to every response.
 *
 * - `X-Frame-Options` + `frame-ancestors` stop clickjacking.
 * - `X-Content-Type-Options` stops MIME sniffing.
 * - `Referrer-Policy` keeps listing URLs out of third-party referrers.
 * - `Strict-Transport-Security` forces HTTPS on production.
 * - `Permissions-Policy` disables features the app does not use.
 */
const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-DNS-Prefetch-Control", value: "on" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), interest-cohort=()",
  },
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains; preload",
  },
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // The Playwright e2e suite runs against 127.0.0.1 while the dev server
  // listens on localhost — both origins must be allowed in development.
  allowedDevOrigins: ["127.0.0.1", "localhost"],
  async headers() {
    return [
      {
        source: "/:path*",
        headers: securityHeaders,
      },
    ];
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "*.supabase.co",
      },
    ],
  },
};

export default nextConfig;
