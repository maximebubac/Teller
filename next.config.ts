import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Native SQLite-Bindings nicht bündeln
  serverExternalPackages: ["@libsql/client", "libsql"],
};

export default nextConfig;
