import type { Metadata } from 'next';
import { RequireRole } from '@/modules/shell/components/RequireRole';
import { getSession } from '@/modules/shell/session';
import { ImportApp } from './ImportApp';

export const metadata: Metadata = { title: 'Import · TA · Visitor Registry' };

export default async function TaImportPage() {
  const session = await getSession();
  return (
    <RequireRole roles={['TA']} session={session}>
      {session && <ImportApp user={session} />}
    </RequireRole>
  );
}
