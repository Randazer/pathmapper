import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Pin the workspace root to this folder so a stray lockfile in a parent
  // directory (e.g. ~/Downloads/package-lock.json) isn't picked up instead.
  turbopack: {
    root: path.resolve(__dirname),
  },
};

export default nextConfig;
