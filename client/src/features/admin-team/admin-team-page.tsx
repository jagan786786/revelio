import { AdminPage } from "@/features/admin-shell";
import { TeamScreen } from "./components/team-screen";

/** Admin: who works here and what they may do. */
export function AdminTeamPage() {
  return (
    <AdminPage
      title="Team"
      description="Who can use the admin tools, and which ones."
      permission="team:manage"
    >
      <TeamScreen />
    </AdminPage>
  );
}
