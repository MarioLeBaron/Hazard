import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // don't auto-write AGENTS.md during `next dev`
  experimental: { agentUpgrade: false },
  // talk JSON files are read from disk at runtime by these routes
  outputFileTracingIncludes: {
    "/api/setup": ["./content/talks/**/*.json"],
    "/talks": ["./content/talks/**/*.json"],
    "/talks/[slug]": ["./content/talks/**/*.json"],
    // logo embedded in PDFs (public/ files are not in the server bundle by default)
    "/api/reports/**": ["./public/brand/b12-logo.png"],
    "/api/cron/weekly": ["./public/brand/b12-logo.png"],
  },
};

export default nextConfig;
