/* One way to talk to the admin's endpoints. Never throws: a problem comes back as words to show. */
export type Sent = { ok: true; id?: number } | { ok: false; error: string };

export async function send(path: string, method: 'POST' | 'PATCH' | 'PUT' | 'DELETE', body?: unknown): Promise<Sent> {
  const res = await fetch(`/api/admin/${path}`, {
    method, headers: { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body),
  }).catch(() => null);
  if (!res) return { ok: false, error: 'could not reach the site. check your connection and try again.' };
  if (res.status === 401) return { ok: false, error: SIGNED_OUT };
  const data = (await res.json().catch(() => null)) as { ok?: boolean; id?: number; error?: string } | null;
  if (!res.ok) return { ok: false, error: data?.error ?? "that didn't save. try again in a moment." };
  return data?.ok === false ? { ok: false, error: 'that was deleted. reload the page.' } : { ok: true, id: data?.id };
}
export const SIGNED_OUT = "you've been signed out. nothing here is lost: sign in again in another tab, then save.";
