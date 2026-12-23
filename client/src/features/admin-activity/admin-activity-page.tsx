import { AdminPage } from "@/features/admin-shell";
import { ActivityScreen } from "./components/activity-screen";

/** Admin: who changed what, and when. */
export function AdminActivityPage() {
  return (
    <AdminPage
      title="Activity"
      description="Every change made with the admin tools, newest first."
      permission="activity:read"
    >
      <ActivityScreen />
    </AdminPage>
  );
}
