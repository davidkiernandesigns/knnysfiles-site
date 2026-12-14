import type { MetadataRoute } from 'next';
import { getContent } from '@/server/content';
import { SITE_URL, absolute } from '@/server/seo';

/* built from the folders in /admin, so a new folder is listed without a code change */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const { projects } = await getContent();
  return [
    { url: `${SITE_URL}/` },
    ...projects.map((p) => ({ url: `${SITE_URL}/work/${p.slug}`, images: [absolute(p.cover).replace(/&/g, '&amp;')] })),
    { url: `${SITE_URL}/privacy` },
  ];
}
