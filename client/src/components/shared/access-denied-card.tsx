import { SectionCard } from "./section-card";

/** What someone without access sees in place of a protected tool. */
export function AccessDeniedCard({
  title = "Admins only",
  children,
}: {
  title?: string;
  children: React.ReactNode;
}) {
  return (
    <SectionCard title={title}>
      <p className="text-sm text-muted-foreground">{children}</p>
    </SectionCard>
  );
}
