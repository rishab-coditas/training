// Placeholder home page. The `shell` module replaces it with a redirect to the user's home (homeFor(role)).
export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col justify-center gap-4 p-8">
      <h1 className="text-3xl font-semibold">Visitor Registry</h1>
      <p className="text-slate-600">The project is set up. Screens arrive as each module is built.</p>
    </main>
  );
}
