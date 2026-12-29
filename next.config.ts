import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  // The YouTube embed refuses to play (error 153) without a Referer: keep the
  // browser default explicit so a platform default can't strip it.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [{ key: "Referrer-Policy", value: "strict-origin-when-cross-origin" }],
      },
    ];
  },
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
