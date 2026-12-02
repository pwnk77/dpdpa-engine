/** @type {import('next').NextConfig} */
const nextConfig = {
  // Evidence uploads go through server actions; the default limit is 1 MB.
  experimental: { serverActions: { bodySizeLimit: "26mb" } },
  // The engine uses ESM-style ".js" imports for ".ts" files.
  webpack: (config) => {
    config.resolve.extensionAlias = { ".js": [".ts", ".tsx", ".js"] };
    return config;
  },
};
export default nextConfig;
