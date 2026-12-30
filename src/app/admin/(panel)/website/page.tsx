import type { Metadata } from 'next';
import { ContentEditor } from '@/components/admin/ContentEditor';
import { getContentForAdmin, previousContent } from '@/server/content';
import { getDb } from '@/server/db';
import { storageKind } from '@/server/media';

export const metadata: Metadata = { title: 'website' };

export default async function WebsitePage() {
  const { content, connected } = await getContentForAdmin().catch(() => ({ content: null, connected: false }));
  const canUndoSave = await getDb().then((db) => (db ? previousContent(db) : null)).then(Boolean, () => false);
  return (
    <>
      <div className="adm-head">
        <div>
          <h1>website</h1>
          <p>everything on the public site. changes go live when you save, and not before.</p>
        </div>
      </div>
      {content ? <ContentEditor initial={content} connected={connected} uploads={storageKind() !== null} canUndoSave={canUndoSave} /> : <p className="note">could not load the content.</p>}
    </>
  );
}
