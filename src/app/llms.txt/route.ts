import { getContent } from '@/server/content';
import { PHOTOGRAPHER, SITE_URL, cityOf, projectDescription, siteDescription } from '@/server/seo';

/* a plain summary of the site for AI assistants (llmstxt.org), written from what is in /admin */
export async function GET() {
  const content = await getContent();
  const { about, projects, site } = content;
  const city = cityOf(content);
  const bio = [about.bioLead, about.bioBody].map((s) => s.trim()).filter((s) => s && !s.startsWith('['));
  const lines = [
    `# ${site.name}`,
    `> ${siteDescription(content)}`,
    ...bio,
    `- Photographer: ${PHOTOGRAPHER}`,
    ...(city ? [`- Based in: ${city}`] : []),
    `- Instagram: ${about.instagramUrl}`,
    `- Book a shoot: ${SITE_URL}/#contact`,
    '## Folders',
    projects.map((p) => `- [${p.name}](${SITE_URL}/work/${p.slug}): ${projectDescription(content, p)}`).join('\n'),
  ];
  return new Response(`${lines.join('\n\n')}\n`, { headers: { 'content-type': 'text/plain; charset=utf-8' } });
}
