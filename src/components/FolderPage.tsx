'use client';

import { useContent } from '@/content/context';
import { Folder } from './Folder';
import { Gallery } from './Gallery';
import { SplitTitle } from './Motion';
import { SiteLink } from './SiteLink';

/* Everything on a folder's page. Shared by /work/<folder> and the live preview in the admin. */
export function FolderPage({ slug }: { slug: string }) {
  const { about, projects, site } = useContent();
  const index = projects.findIndex((p) => p.slug === slug);
  if (index < 0) return null;
  const next = projects[(index + 1) % projects.length];
  return (
    <>
      <Gallery project={projects[index]} />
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
    </>
  );
}
