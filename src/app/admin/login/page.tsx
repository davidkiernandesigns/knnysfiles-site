import { redirect } from 'next/navigation';
import { LoginForm } from '@/components/admin/LoginForm';
import { isAdmin } from '@/server/auth';
import { getContentForAdmin } from '@/server/content';
import { getEnv } from '@/server/env';

export default async function LoginPage() {
  if (await isAdmin()) redirect('/admin');
  const name = await getContentForAdmin().then((c) => c.content.site.name).catch(() => 'the archive');
  return <LoginForm configured={Boolean(getEnv().adminPassword)} name={name} />;
}
