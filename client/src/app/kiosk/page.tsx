import type { Metadata } from 'next';
import { RequireRole } from '@/modules/shell/components/RequireRole';
import { getSession } from '@/modules/shell/session';
import { KioskApp } from './KioskApp';

export const metadata: Metadata = { title: 'Check in · Visitor Registry' };

export default async function KioskPage() {
  const session = await getSession();
  return (
    <RequireRole roles={['KIOSK', 'RECEPTION']} session={session}>
      <KioskApp />
    </RequireRole>
  );
}
