import { guard } from '@/server/auth';
import { restorePrevious } from '@/server/content';
import { getDb } from '@/server/db';
import { friendly } from '@/server/reply';
import { Bad } from '@/server/clients';

/* "undo last save": the site goes back to how it was before the last save. Doing it again puts the save back. */
export async function POST(request: Request) {
  const denied = await guard(request);
  if (denied) return denied;
  return friendly(async () => {
    const db = await getDb();
    const content = db && (await restorePrevious(db));
    if (!content) throw new Bad('there is no earlier version to go back to yet.');
    return { ok: true, content };
  });
}
