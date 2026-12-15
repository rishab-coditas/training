import Link from 'next/link';

const LINKS = [
  { href: '/ta', label: 'Today' },
  { href: '/ta/rounds', label: 'Rounds' },
  { href: '/ta/import', label: 'Import' },
  { href: '/ta/planner', label: 'Planner' },
  { href: '/ta/invites', label: 'Invites' },
];

/** Section links for the TA portal. INTERVIEWER only sees Rounds. */
export function TaNav({ current, interviewerOnly = false }: { current: string; interviewerOnly?: boolean }) {
  const links = interviewerOnly ? LINKS.filter((l) => l.href === '/ta/rounds') : LINKS;
  return (
    <nav aria-label="TA portal" className="mb-4 flex flex-wrap gap-2">
      {links.map((l) => (
        <Link
          key={l.href}
          href={l.href}
          aria-current={l.href === current ? 'page' : undefined}
          className={`rounded px-3 py-1.5 text-sm ${
            l.href === current ? 'bg-slate-900 text-white' : 'bg-white text-slate-700 hover:bg-slate-100'
          }`}
        >
          {l.label}
        </Link>
      ))}
    </nav>
  );
}
