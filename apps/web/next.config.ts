import type { NextConfig } from "next";
const config: NextConfig = {
  output: "export", trailingSlash: true, poweredByHeader: false,
  ...(process.env.EXPLORER_OUTPUT_DIRECTORY?{distDir:process.env.EXPLORER_OUTPUT_DIRECTORY}:{}),
  images: { unoptimized: true },
  experimental: { cpus: 2 },
  webpack(config, { webpack }) {
    if (process.env.NEXT_PUBLIC_EXPLORER_MODE === "hosted") {
      // Keep the loopback catalog outside the hosted module graph.
      config.plugins.push(new webpack.IgnorePlugin({ resourceRegExp: /^\.\/(?:public-catalog|agentsafety-main-evidence)\.json$/ }));
    }
    return config;
  },
};
export default config;
