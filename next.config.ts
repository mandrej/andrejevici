import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  output: 'export',
  distDir: 'dist',
  images: {
    unoptimized: true, // Required for static exports
  },
  reactStrictMode: true,
  devIndicators: false,
}

export default nextConfig
