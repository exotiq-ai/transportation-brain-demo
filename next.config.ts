import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  outputFileTracingRoot: process.cwd(),
  devIndicators: false,
  // Server-side names from the handoff, exposed to the in-browser tool registry.
  env: {
    NEXT_PUBLIC_ADAPTER: process.env.ADAPTER ?? "mock",
    NEXT_PUBLIC_DEMO_NOW: process.env.DEMO_NOW ?? "",
  },
};

export default nextConfig;
