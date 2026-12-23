import { AdminPage } from "@/features/admin-shell";
import { RulesScreen } from "./components/rules-screen";

/** Admin: the tax rules and insurance ranges every fair price is worked out from. */
export function AdminRulesPage() {
  return (
    <AdminPage
      title="Tax and insurance"
      description="Every fair price is worked out from these. A change starts on its date and can be undone."
      permission="rules:manage"
    >
      <RulesScreen />
    </AdminPage>
  );
}
