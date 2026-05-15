/** @type {import('next').NextConfig} */
const nextConfig = {
  // Strict mode catches double-render bugs early in development
  reactStrictMode: true,
  // Backend is a separate Hono server — we just proxy in dev to avoid CORS
  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination: `${process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8080"}/:path*`,
      },
    ];
  },
};

export default nextConfig;
