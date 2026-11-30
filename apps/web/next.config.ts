import type { NextConfig } from "next";
const config: NextConfig = {
  output: "export", trailingSlash: true, poweredByHeader: false,
  ...(process.env.EXPLORER_OUTPUT_DIRECTORY?{distDir:process.env.EXPLORER_OUTPUT_DIRECTORY}:{}),
  images: { unoptimized: true },
  experimental: { cpus: 2 },
};
export default config;
