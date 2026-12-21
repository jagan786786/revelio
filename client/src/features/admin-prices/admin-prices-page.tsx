import { AccessDeniedCard } from "@/components/shared/access-denied-card";
import { PageHeader } from "@/components/shared/page-header";
import { RequirePermission } from "@/features/account";
import { PublishPriceForm } from "./components/publish-price-form";

/** Server shell: static header; the permission check and form run in the browser. */
export function AdminPricesPage() {
  return (
    <>
      <PageHeader
        title="Publish ex-showroom prices"
        description="Manufacturer price changes go live for every buyer from their start date."
      />
      <RequirePermission
        permission="prices:publish"
        fallback={
          <AccessDeniedCard>
            Publishing prices needs an admin account. Ask an admin if you need access.
          </AccessDeniedCard>
        }
      >
        <PublishPriceForm />
      </RequirePermission>
    </>
  );
}
