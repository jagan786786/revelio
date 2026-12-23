/** What a list says before it has anything to show; nothing once it does. */
export function ListState({
  loading,
  failed,
  empty,
  emptyText,
}: {
  loading: boolean;
  failed: boolean;
  empty: boolean;
  emptyText: string;
}) {
  if (loading) return <p className="p-6 text-sm text-muted-foreground">Loading…</p>;
  if (failed) {
    return (
      <p role="alert" className="p-6 text-sm text-destructive">
        This didn’t load. Check you’re on the admin network, then reload.
      </p>
    );
  }
  return empty ? <p className="p-6 text-sm text-muted-foreground">{emptyText}</p> : null;
}
