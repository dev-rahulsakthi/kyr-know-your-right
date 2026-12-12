import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  // Lets a dev server run beside a production build without sharing .next.
  distDir: process.env.KYR_DIST_DIR || ".next",
  devIndicators: false,
};

export default nextConfig;
