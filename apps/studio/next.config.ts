import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@studioflow/core", "@studioflow/storage"],
  poweredByHeader: false,
  // SFTP publishing (lib/server/publish.ts): ssh2 loads optional native addons at run time.
  serverExternalPackages: ["ssh2", "ssh2-sftp-client", "cpu-features"],
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "same-origin" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
        ],
      },
    ];
  },
};

export default nextConfig;
