import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["exceljs"],
  agentRules: false,
  experimental: {
    agentUpgrade: false,
  },
};

export default nextConfig;
