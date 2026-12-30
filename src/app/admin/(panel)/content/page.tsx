import { redirect } from 'next/navigation';

/* the editor moved to /admin/website. old bookmarks and links still work */
export default function OldContentPage() {
  redirect('/admin/website');
}
