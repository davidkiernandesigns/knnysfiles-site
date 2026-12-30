import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { FolderPage } from '@/components/FolderPage';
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
  const project = content.projects.find((p) => p.slug === slug);
  if (!project) notFound();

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
      <FolderPage slug={project.slug} />
    </main>
  );
}
