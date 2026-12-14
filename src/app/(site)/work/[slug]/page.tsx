import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Gallery } from '@/components/Gallery';
import { Folder } from '@/components/Folder';
import { SiteLink } from '@/components/SiteLink';
import { SplitTitle } from '@/components/Motion';
import { getContent } from '@/server/content';
import { JsonLd } from '@/components/JsonLd';
import { PHOTOGRAPHER, SITE_URL, pageMeta, projectDescription } from '@/server/seo';

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const content = await getContent();
  const project = content.projects.find((p) => p.slug === slug);
  if (!project) return {};
  return {
    title: project.name,
    ...pageMeta(content, {
      path: `/work/${project.slug}`,
      title: `${project.name}, ${content.site.name}`,
      description: projectDescription(content, project),
    }),
  };
}

export default async function ProjectPage({ params }: Props) {
  const { slug } = await params;
  const content = await getContent();
  const { about, projects, site } = content;
  const index = projects.findIndex((p) => p.slug === slug);
  if (index < 0) notFound();
  const project = projects[index];
  const next = projects[(index + 1) % projects.length];

  return (
    <main>
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'ImageGallery',
          name: project.name,
          url: `${SITE_URL}/work/${project.slug}`,
          description: projectDescription(content, project),
          author: { '@type': 'Person', name: PHOTOGRAPHER },
          image: project.photos.filter((p) => p.image).slice(0, 12).map((p) => ({
            '@type': 'ImageObject',
            contentUrl: new URL(p.image!, SITE_URL).href,
            caption: p.alt || undefined,
            creator: { '@type': 'Person', name: PHOTOGRAPHER },
          })),
        }}
      />
      <Gallery project={project} />
      <section className="next">
        <div className="next-cta">
          <SplitTitle text="want a set like this?" />
          <SiteLink className="button" href="/#contact">book a shoot</SiteLink>
        </div>
        <div className="next-folder">
          next folder
          <Folder project={next} />
        </div>
      </section>
      <footer className="mini-foot">
        <span>© {new Date().getFullYear()} {site.name}</span>
        <span className="mini-links">
          <SiteLink href="/privacy">privacy</SiteLink>
          <a href={about.instagramUrl} target="_blank" rel="noopener">{about.instagramHandle}</a>
        </span>
      </footer>
    </main>
  );
}
