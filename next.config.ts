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

const config: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  async redirects() {
    // one address for the site: www goes to the bare domain
    return [{ source: '/:path*', has: [{ type: 'host', value: 'www.knnysarchive.com' }], destination: 'https://knnysarchive.com/:path*', permanent: true }];
  },
  async headers() {
    return [{ source: '/:path*', headers: security }];
  },
};

export default config;

initOpenNextCloudflareForDev();
