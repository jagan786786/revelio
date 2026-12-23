import { AdminPage } from "@/features/admin-shell";
import { OverviewScreen } from "./components/overview-screen";

/** Admin: what needs attention now, and the way to every tool. */
export function AdminHomePage() {
  return (
    <AdminPage
      title="Admin home"
      description="What needs attention now."
      permission="overview:read"
    >
      <OverviewScreen />
    </AdminPage>
  );
}
