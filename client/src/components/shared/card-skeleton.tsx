/** A card's place while its content loads. `label` is for screen readers. */
export function CardSkeleton({ label, rows = 4 }: { label: string; rows?: number }) {
  return (
    <div role="status" className="space-y-4 rounded-xl border bg-card p-5 sm:p-6">
      <span className="sr-only">{label}</span>
      {Array.from({ length: rows }, (_, row) => (
        <div key={row} aria-hidden className="flex justify-between gap-6">
          <span className="h-4 w-2/5 animate-pulse rounded bg-muted" />
          <span className="h-4 w-24 animate-pulse rounded bg-muted" />
        </div>
      ))}
    </div>
  );
}
