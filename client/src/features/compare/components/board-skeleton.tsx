/** Placeholder rows while the first live board loads, so the page doesn't jump. */
export function BoardSkeleton() {
  return (
    <div aria-busy="true" aria-live="polite" className="rounded-xl border bg-card">
      <span className="sr-only">Loading showroom prices…</span>
      <ol className="divide-y" aria-hidden>
        {[0, 1, 2, 3].map((row) => (
          <li key={row} className="flex items-center gap-4 px-5 py-5 sm:px-6">
            <span className="size-9 shrink-0 animate-pulse rounded-full bg-muted" />
            <span className="flex-1 space-y-2">
              <span className="block h-4 w-2/5 animate-pulse rounded bg-muted" />
              <span className="block h-3 w-1/4 animate-pulse rounded bg-muted" />
            </span>
            <span className="h-6 w-24 animate-pulse rounded bg-muted" />
          </li>
        ))}
      </ol>
    </div>
  );
}
