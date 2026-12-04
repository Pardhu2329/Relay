import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["postgres"],
  poweredByHeader: false,
  agentRules: false,
  devIndicators: false,
  experimental: {
    agentUpgrade: false,
  },
};

export default nextConfig;
