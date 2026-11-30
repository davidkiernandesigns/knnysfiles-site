import { guard } from '@/server/auth';
import { MAX_D1_BYTES, MAX_R2_BYTES, putMedia, storageKind } from '@/server/media';

const types: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

/* the browser's claimed type is only a label, so check the file's first bytes are really that kind of image */
function isImage(bytes: Uint8Array, type: string) {
  const at = (offset: number, sig: number[]) => sig.every((b, i) => bytes[offset + i] === b);
  if (type === 'image/jpeg') return at(0, [0xff, 0xd8, 0xff]);
  if (type === 'image/png') return at(0, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (type === 'image/webp') return at(0, [0x52, 0x49, 0x46, 0x46]) && at(8, [0x57, 0x45, 0x42, 0x50]);
  return false;
}

export async function POST(request: Request) {
  const denied = await guard(request);
  if (denied) return denied;
  const kind = storageKind();
  if (!kind) return Response.json({ error: 'photo storage is not connected' }, { status: 503 });
  const file = (await request.formData().catch(() => null))?.get('file');
  if (!(file instanceof File) || !types[file.type]) return Response.json({ error: 'upload a jpg, png or webp' }, { status: 415 });
  const max = kind === 'r2' ? MAX_R2_BYTES : MAX_D1_BYTES;
  if (file.size > max) return Response.json({ error: `that photo is over ${Math.round(max / 100_000) / 10} MB` }, { status: 413 });
  // photos for a change request to David sit at the top level as /media/<id>.jpg, the shape Studio OS accepts.
  // they are never part of the site content, so the editor's unused-photo cleanup leaves them alone.
  const forRequest = new URL(request.url).searchParams.get('for') === 'request' && file.type === 'image/jpeg';
  const key = forRequest ? `${crypto.randomUUID()}.jpg` : `img/${crypto.randomUUID()}.${types[file.type]}`;
  const data = await file.arrayBuffer();
  if (!isImage(new Uint8Array(data, 0, Math.min(16, data.byteLength)), file.type)) return Response.json({ error: 'that file is not a jpg, png or webp' }, { status: 415 });
  await putMedia(key, data, file.type);
  return Response.json({ src: `/media/${key}` });
}
