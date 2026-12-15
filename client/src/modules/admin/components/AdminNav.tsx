import Link from 'next/link';

const LINKS = [
  { href: '/admin', label: 'Overview' },
  { href: '/admin/settings', label: 'Settings' },
  { href: '/admin/users', label: 'Users' },
  { href: '/admin/cards', label: 'Cards' },
  { href: '/admin/audit', label: 'Audit log' },
];

export function AdminNav({ current }: { current: string }) {
  return (
    <nav aria-label="Admin" className="mb-4 flex flex-wrap gap-2">
      {LINKS.map((l) => (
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
