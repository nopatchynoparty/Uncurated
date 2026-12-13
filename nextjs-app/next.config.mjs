/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    // Import only the icons we use, not the whole library.
    optimizePackageImports: ["@phosphor-icons/react"],
  },
};

export default nextConfig;
