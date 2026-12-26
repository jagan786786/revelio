/** What a list says before it has anything to show; nothing once it does. */
export function ListState({
  loading,
  error,
  empty,
  emptyText,
}: {
  loading: boolean;
  error: Error | null;
  empty: boolean;
  emptyText: string;
}) {
  if (loading) return <p className="p-6 text-sm text-muted-foreground">Loading…</p>;
  if (error) {
    return (
      <p role="alert" className="p-6 text-sm text-destructive">
        {error.message}
      </p>
    );
  }
  return empty ? <p className="p-6 text-sm text-muted-foreground">{emptyText}</p> : null;
}
