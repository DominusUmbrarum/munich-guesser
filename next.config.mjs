/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  experimental: { optimizePackageImports: ["framer-motion"] },
  async headers() {
    return [
      {
        // Sounds ändern sich praktisch nie: eine Woche im Browser behalten
        source: "/sounds/:file*",
        headers: [{ key: "Cache-Control", value: "public, max-age=604800, stale-while-revalidate=86400" }],
      },
    ];
  },
};
export default nextConfig;
