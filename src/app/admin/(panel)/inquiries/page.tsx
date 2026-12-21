import type { Metadata } from 'next';
import { InquiryBoard } from '@/components/admin/InquiryBoard';
import { listInquiries } from '@/server/inquiries';

export const metadata: Metadata = { title: 'inquiries' };

type Props = { searchParams: Promise<{ id?: string }> };

export default async function InquiriesPage({ searchParams }: Props) {
  const [inquiries, { id }] = await Promise.all([listInquiries().catch(() => []), searchParams]);
  return (
    <>
      <div className="adm-head">
        <div>
          <h1>inquiries</h1>
          <p>everything from the book a shoot form. move each one along as you reply and book it.</p>
        </div>
      </div>
      <InquiryBoard initial={inquiries} openFirst={Number(id) || undefined} />
    </>
  );
}
