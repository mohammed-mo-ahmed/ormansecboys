import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';

const withNextIntl = createNextIntlPlugin('./src/lib/i18n/request.ts');

const nextConfig: NextConfig = {
  images: {
    unoptimized: true,
  },

  env: {
    NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL ?? 'https://ormansecboys.vercel.app',
  },

  outputFileTracingIncludes: {
    '/api/exam-roster': ['./temporary-private-backup/exam-roster.xlsx'],
  },
};

export default withNextIntl(nextConfig);
