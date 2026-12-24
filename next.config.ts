import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Keeps `next dev` from generating extra files in the repository
  agentRules: false,
  experimental: { agentUpgrade: false },
};

export default nextConfig;
