// Shown instantly when a page is tapped, while its data loads over the network.
export function PageSkeleton() {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-6 pt-8 pb-24 sm:pb-8">
      <span className="sr-only">Loading…</span>
      <div className="animate-pulse space-y-4" aria-hidden="true">
        <div className="h-7 w-40 rounded-md bg-zinc-200 dark:bg-zinc-800" />
        <div className="h-4 w-56 rounded-md bg-zinc-200 dark:bg-zinc-800" />
        {[0, 1, 2, 3, 4].map((row) => (
          <div key={row} className="h-14 rounded-lg bg-zinc-100 dark:bg-zinc-900" />
        ))}
      </div>
    </main>
  );
}
