import type { Metadata } from 'next';
import type { Content, Project } from '@/content/site';

/* The one address search engines and link previews should use. www and the workers.dev address point back here. */
export const SITE_URL = 'https://knnysarchive.com';
export const PHOTOGRAPHER = 'Kenny Graham';

/* text still in [brackets] is a placeholder nobody has filled in, so it never reaches a search result */
const real = (s: string) => (s.trim().startsWith('[') ? '' : s.trim());
export const cityOf = (content: Content) => real(content.site.city).replace(/[\s.,]+$/, '');

export const siteDescription = (content: Content) => {
  const city = cityOf(content);
  return `${content.site.name}, photography by ${PHOTOGRAPHER}${city ? ` in ${city}` : ''}. Browse the folders and book a shoot.`;
};

export const projectDescription = (content: Content, project: Project) => {
  const text = real(project.description).replace(/\s+/g, ' ');
  if (text) return text.length > 160 ? `${text.slice(0, 157).replace(/\s+\S*$/, '')}...` : text;
  const city = cityOf(content);
  return `${project.name}: photographs by ${PHOTOGRAPHER}${city ? ` in ${city}` : ''}.`;
};

export const absolute = (src: string) => new URL(src, SITE_URL).href;

/* link previews show the folder icon on every page (public/share.png) */
const share = { url: '/share.png', width: 1200, height: 630 };

/* the featured folder's cover, or the first folder's: the photo search engines are told about */
export const homeImage = (content: Content) => {
  const lead = content.projects.find((p) => p.slug === content.site.featured) ?? content.projects[0];
  return absolute(lead?.cover || content.about.portrait);
};

export function pageMeta(content: Content, page: { path: string; title: string; description: string }): Metadata {
  return {
    description: page.description,
    alternates: { canonical: page.path },
    openGraph: {
      type: 'website',
      locale: 'en_US',
      siteName: content.site.name,
      url: page.path,
      title: page.title,
      description: page.description,
      images: [{ ...share, alt: page.title }],
    },
    twitter: { card: 'summary_large_image', title: page.title, description: page.description, images: [share.url] },
  };
}
