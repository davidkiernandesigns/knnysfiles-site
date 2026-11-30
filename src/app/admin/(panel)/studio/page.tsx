import type { Metadata } from 'next';
import { DkMark } from '@/components/admin/DkMark';
import { StudioBoard } from '@/components/admin/StudioBoard';
import { storageKind } from '@/server/media';

export const metadata: Metadata = { title: 'david kiernan designs' };

export default function StudioPage() {
  return (
    <>
      <header className="dk-head">
        <DkMark />
        <div>
          <h1>david kiernan designs</h1>
          <p>your web designer. ask for changes here and see how the site is doing.</p>
        </div>
      </header>
      <StudioBoard uploads={storageKind() !== null} />
    </>
  );
}
