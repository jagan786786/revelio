import { CardSkeleton } from "./card-skeleton";
import { PageHeader } from "./page-header";

/**
 * A page's title and the shape of its content, in the HTML itself. For the Suspense boundary round
 * a page that reads its URL: without it the page is blank until all its JavaScript has arrived.
 */
export function PageSkeleton({ title }: { title: string }) {
  return (
    <>
      <PageHeader title={title} />
      <div className="space-y-6">
        <CardSkeleton label={`Loading ${title}…`} rows={3} />
        <CardSkeleton rows={5} />
      </div>
    </>
  );
}
