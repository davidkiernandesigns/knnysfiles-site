import { Bad } from './clients';

/* Runs a change and answers with its result. A problem the owner can fix comes back in plain words (422);
   anything else is logged and answered with a general message. */
export async function friendly(job: () => Promise<unknown>) {
  try {
    return Response.json(await job());
  } catch (error) {
    if (error instanceof Bad) return Response.json({ error: error.message }, { status: 422 });
    console.error('admin:', error);
    return Response.json({ error: 'that didn\'t save. try again in a moment.' }, { status: 500 });
  }
}
