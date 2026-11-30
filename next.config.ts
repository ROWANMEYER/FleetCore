import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  reactCompiler: true,
  experimental: { cpus: 2 },
  turbopack: {
    root: process.cwd(),
  },
  async headers() {
    return [
      {
        // Never cache the service worker so updates propagate quickly
        // (Vercel/other CDNs would otherwise serve a stale sw.js for a long time)
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "public, max-age=0, must-revalidate" },
        ],
      },
      {
        // Short cache for the manifest (harmless to revalidate)
        source: "/manifest.webmanifest",
        headers: [{ key: "Cache-Control", value: "public, max-age=3600" }],
      },
    ];
  },
};

export default nextConfig;
