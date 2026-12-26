import { AdminPage } from "@/features/admin-shell";
import { ApplicationList } from "./components/application-list";

/** Administrators: is this dealer who they say, and is this showroom theirs? */
export function AdminDealersPage() {
  return (
    <AdminPage
      title="Dealers"
      description="Look at the papers before you approve. An approved dealer answers buyers and gets the number of those who choose them."
      permission="dealers:verify"
    >
      <ApplicationList />
    </AdminPage>
  );
}
