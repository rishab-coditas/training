import path from 'node:path';
import type { NextConfig } from 'next';

// In development the Next server proxies /api to Express. On the VM nginx routes /api directly.
const apiUrl = process.env.API_URL ?? 'http://localhost:4000';

const nextConfig: NextConfig = {
  output: 'standalone',
  // Monorepo: trace files from the repo root so the standalone build includes @vr/shared.
  outputFileTracingRoot: path.join(process.cwd(), '..'),
  transpilePackages: ['@vr/shared'],
  // Production builds type-check app code only; `npm run typecheck` also covers the tests.
  typescript: { tsconfigPath: 'tsconfig.build.json' },
  async rewrites() {
    return [{ source: '/api/:path*', destination: `${apiUrl}/api/:path*` }];
  },
};

export default nextConfig;
