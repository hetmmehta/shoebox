import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  // Tesseract spawns worker threads from files on disk, so it can't be bundled.
  serverExternalPackages: ["tesseract.js"],
  experimental: {
    // Receipt photos are shrunk in the browser first, but leave room for large ones.
    serverActions: { bodySizeLimit: "10mb" },
  },
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
