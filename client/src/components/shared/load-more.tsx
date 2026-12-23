import { Button } from "@/components/ui/button";

type LoadMoreProps = {
  label: string;
  hasMore: boolean;
  loading: boolean;
  failed: boolean;
  onLoad: () => void;
};

/** The foot of a list read a page at a time; nothing when there is no more. */
export function LoadMore({ label, hasMore, loading, failed, onLoad }: LoadMoreProps) {
  if (!hasMore) return null;
  return (
    <div className="flex items-center gap-3 border-t px-5 py-4 sm:px-6">
      <Button size="sm" variant="outline" disabled={loading} onClick={onLoad}>
        {loading ? "Loading…" : label}
      </Button>
      {failed && (
        <p role="alert" className="text-sm text-destructive">
          Those didn’t load. Try again.
        </p>
      )}
    </div>
  );
}
