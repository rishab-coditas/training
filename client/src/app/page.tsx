import { redirect } from 'next/navigation';
import { getSession } from '@/modules/shell/session';
import { resolveHome } from './home';

// `/` has no screen of its own: send the user to their role's home page, or to /login.
export default async function HomePage() {
  redirect(resolveHome(await getSession()));
}
