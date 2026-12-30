import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  images: {
    unoptimized: true,
  },
  async rewrites() {
    const backendBase =
      process.env.BACKEND_PROXY_TARGET ?? "https://vorsy.onrender.com";
    return [
      {
        source: "/api/v1/:path*",
        destination: `${backendBase.replace(/\/+$/, "")}/api/v1/:path*`,
      },
    ];
  },
};

export default nextConfig;
