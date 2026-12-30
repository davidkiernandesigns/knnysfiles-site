import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/server/seo';

/* everyone may read the public pages, AI search included. the admin and the api are nobody's business */
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: '*', allow: '/', disallow: ['/admin', '/api/', '/site-preview'] }, sitemap: `${SITE_URL}/sitemap.xml` };
}
