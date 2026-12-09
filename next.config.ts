import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  async headers() {
    const staticContentSecurityPolicy = [
      "default-src 'self'",
      "script-src 'self'",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "img-src 'self' data: blob: https://images.unsplash.com",
      "font-src https://fonts.gstatic.com",
      "connect-src 'self' https://fonts.googleapis.com https://fonts.gstatic.com",
      "base-uri 'self'",
      "form-action 'self'",
      "frame-ancestors 'none'",
      "object-src 'none'",
    ].join("; ");

    return [
      {
        source: "/_next/static/:path*",
        headers: [{ key: "Content-Security-Policy", value: staticContentSecurityPolicy }],
      },
      {
        source: "/_next/image",
        headers: [{ key: "Content-Security-Policy", value: staticContentSecurityPolicy }],
      },
      {
        source: "/favicon.ico",
        headers: [{ key: "Content-Security-Policy", value: staticContentSecurityPolicy }],
      },
    ];
  },
  images: {
    remotePatterns: [{ protocol: "https", hostname: "images.unsplash.com" }],
    minimumCacheTTL: 31_536_000,
  },
};

export default nextConfig;
