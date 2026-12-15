import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getSession, homeFor } from '@/modules/shell/session';
import { LoginScreen } from './LoginScreen';

export const metadata: Metadata = { title: 'Sign in · Visitor Registry' };

export default async function LoginPage() {
  const session = await getSession();
  if (session) redirect(homeFor(session.role));

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center gap-6 p-6">
      <div>
        <h1 className="text-3xl font-semibold">Visitor Registry</h1>
        <p className="text-slate-600">Sign in with your staff or kiosk account.</p>
      </div>
      <LoginScreen />
    </main>
  );
}
