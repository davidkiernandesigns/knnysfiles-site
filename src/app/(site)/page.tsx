import type { Metadata } from 'next';
import { Hero } from '@/components/Hero';
import { Work } from '@/components/Work';
import { About } from '@/components/About';
import { Contact } from '@/components/Contact';
import { Footer } from '@/components/Footer';
import { JsonLd } from '@/components/JsonLd';
import { getContent } from '@/server/content';
import { PHOTOGRAPHER, SITE_URL, cityOf, homeImage, pageMeta, siteDescription } from '@/server/seo';

export async function generateMetadata(): Promise<Metadata> {
  const content = await getContent();
  const city = cityOf(content);
  const title = `${content.site.name}, photography by ${PHOTOGRAPHER}${city ? ` in ${city}` : ''}`;
  return { title: { absolute: title }, ...pageMeta(content, { path: '/', title, description: siteDescription(content) }) };
}

export default async function Home() {
  const content = await getContent();
  const { about, site } = content;
  const city = cityOf(content);
  const email = site.email && !site.email.startsWith('[') ? site.email : undefined;
  return (
    <main>
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@graph': [
            { '@type': 'WebSite', '@id': `${SITE_URL}/#website`, url: SITE_URL, name: site.name },
            {
              '@type': 'ProfessionalService',
              '@id': `${SITE_URL}/#business`,
              name: site.name,
              url: SITE_URL,
              description: siteDescription(content),
              image: homeImage(content),
              email,
              areaServed: city || undefined,
              founder: { '@type': 'Person', name: PHOTOGRAPHER, jobTitle: 'Photographer', sameAs: [about.instagramUrl] },
              sameAs: [about.instagramUrl],
              knowsAbout: content.projects.map((p) => p.name),
            },
          ],
        }}
      />
      <Hero />
      <Work />
      <About />
      <Contact />
      <Footer />
    </main>
  );
}
