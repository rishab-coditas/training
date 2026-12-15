import type { Metadata } from 'next';
import { RequireRole } from '@/modules/shell/components/RequireRole';
import { getSession } from '@/modules/shell/session';
import { PlannerApp } from './PlannerApp';

export const metadata: Metadata = { title: 'Planner · TA · Visitor Registry' };

export default async function TaPlannerPage() {
  const session = await getSession();
  return (
    <RequireRole roles={['TA']} session={session}>
      {session && <PlannerApp user={session} />}
    </RequireRole>
  );
}
