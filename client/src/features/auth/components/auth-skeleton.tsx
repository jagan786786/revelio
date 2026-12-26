import { AuthCard } from "./form-parts";

/** The card's place in the HTML while the form's JavaScript arrives, so the page isn't blank. */
export function AuthSkeleton({ title, fields }: { title: string; fields: number }) {
  return (
    <AuthCard title={title}>
      <div role="status" className="space-y-4">
        <span className="sr-only">Loading the form…</span>
        {Array.from({ length: fields + 1 }, (_, field) => (
          <span
            key={field}
            aria-hidden
            className="block h-11 w-full animate-pulse rounded-lg bg-muted"
          />
        ))}
      </div>
    </AuthCard>
  );
}
