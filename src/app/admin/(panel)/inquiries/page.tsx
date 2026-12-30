import type { Metadata } from 'next';
import { InquiryBoard } from '@/components/admin/InquiryBoard';
import { loadCrm } from '@/server/crm';

export const metadata: Metadata = { title: 'inquiries' };

type Props = { searchParams: Promise<{ id?: string }> };

export default async function InquiriesPage({ searchParams }: Props) {
  const [{ inquiries, shoots }, { id }] = await Promise.all([loadCrm(), searchParams]);
  return (
    <>
      <div className="adm-head">
        <div>
          <h1>inquiries</h1>
          <p>everything from the book a shoot form. reply, then press book it to make it a shoot.</p>
        </div>
      </div>
      <InquiryBoard initial={inquiries} openFirst={Number(id) || undefined} shoots={shoots.map(({ id, inquiry_id, status, shoot_date }) => ({ id, inquiry_id, status, shoot_date }))} />
    </>
  );
}
