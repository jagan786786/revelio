import { AccessDeniedCard } from "@/components/shared/access-denied-card";
import { PageHeader } from "@/components/shared/page-header";
import { RequirePermission } from "@/features/account";
import { PublishOfferForm } from "./components/publish-offer-form";

/** Server shell: static header; the permission check and form run in the browser. */
export function AdminOffersPage() {
  return (
    <>
      <PageHeader
        title="Record showroom quotes"
        description="Each quote shows on the Showrooms page from its start date, ranked against the fair price."
      />
      <RequirePermission
        permission="offers:publish"
        fallback={
          <AccessDeniedCard>
            Recording showroom quotes needs an admin account. Ask an admin if you need access.
          </AccessDeniedCard>
        }
      >
        <PublishOfferForm />
      </RequirePermission>
    </>
  );
}
