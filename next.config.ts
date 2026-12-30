import type { NextConfig } from 'next';
import { initOpenNextCloudflareForDev } from '@opennextjs/cloudflare';

/* Sent with every page, route and photo. They don't restrict scripts or images (the site loads its own code and
   Unsplash examples), only what is never needed: being framed by another site, plugins, a changed <base>,
   forms posting elsewhere, guessing a file's type, and access to the camera, microphone or location. */
const security = [
  { key: 'Content-Security-Policy', value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'; upgrade-insecure-requests" },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()' },
  { key: 'Strict-Transport-Security', value: 'max-age=63072000' },
];

/* the page the website editor shows beside its form: the admin on this site may frame it, nobody else may */
const preview = [
  ...security.map((h) => h.key === 'X-Frame-Options' ? { ...h, value: 'SAMEORIGIN' } : h.key === 'Content-Security-Policy' ? { ...h, value: h.value.replace("frame-ancestors 'none'", "frame-ancestors 'self'") } : h),
  { key: 'Cache-Control', value: 'private, no-store' },
  { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
];

const config: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  async redirects() {
    // one address for the site: www goes to the bare domain
    return [{ source: '/:path*', has: [{ type: 'host', value: 'www.knnysarchive.com' }], destination: 'https://knnysarchive.com/:path*', permanent: true }];
  },
  async headers() {
    // a later match wins over an earlier one for the same header
    return [{ source: '/:path*', headers: security }, { source: '/site-preview', headers: preview }];
  },
};

export default config;

initOpenNextCloudflareForDev();
