import type { NextConfig } from 'next';

/**
 * 브라우저는 같은 출처의 /api/* 만 호출하고, Next.js가 API 서버로 프록시한다.
 * → 세션 쿠키가 1st-party가 되고 CORS 설정이 필요 없다 (docs/01-architecture.md §2.1)
 */
const apiOrigin = process.env.API_ORIGIN ?? 'http://localhost:4000';

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  transpilePackages: ['@tasty-log/shared'],
  turbopack: {
    rules: {
      '*.css': {
        loaders: ['@tailwindcss/turbopack'],
        as: '*.css',
      },
    },
  },
  async rewrites() {
    return [{ source: '/api/:path*', destination: `${apiOrigin}/api/:path*` }];
  },
};

export default nextConfig;
