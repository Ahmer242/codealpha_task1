import type { NextConfig } from "next";
import { assertWebBuildEnv } from "./src/lib/env";

assertWebBuildEnv(process.env);

function toOrigin(value: string | undefined): string | null {
  if (!value?.trim()) {
    return null;
  }
  try {
    return new URL(value).origin;
  } catch {
    return null;
  }
}

const supabaseOrigin = toOrigin(process.env.NEXT_PUBLIC_SUPABASE_URL);
const apiOrigin = toOrigin(process.env.NEXT_PUBLIC_API_URL);

const connectSrc = ["'self'", supabaseOrigin, apiOrigin, "https://challenges.cloudflare.com"]
  .filter((v): v is string => Boolean(v))
  .join(" ");

const imgSrc = ["'self'", "data:", "blob:", supabaseOrigin]
  .filter((v): v is string => Boolean(v))
  .join(" ");

const isDev = process.env.NODE_ENV === "development";

const scriptSrc = [
  "'self'",
  "'unsafe-inline'",
  // React and Next.js DevTools require eval() in development for debugging/callstacks;
  // production builds never use eval().
  ...(isDev ? ["'unsafe-eval'"] : []),
  "https://challenges.cloudflare.com",
].join(" ");

const cspHeader = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "form-action 'self'",
  `script-src ${scriptSrc}`,
  "style-src 'self' 'unsafe-inline'",
  `img-src ${imgSrc}`,
  `connect-src ${connectSrc}`,
  "frame-src https://challenges.cloudflare.com",
].join("; ");

const nextConfig: NextConfig = {
  experimental: {
    agentFeedback: true,
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: cspHeader },
          { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};

export default nextConfig;
