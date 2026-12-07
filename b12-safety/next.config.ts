import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // talk JSON files are read from disk at runtime by these routes
  outputFileTracingIncludes: {
    "/api/setup": ["./content/talks/**/*.json"],
    "/talks": ["./content/talks/**/*.json"],
    "/talks/[slug]": ["./content/talks/**/*.json"],
  },
};

export default nextConfig;
