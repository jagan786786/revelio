import { createAccountApi } from "./account/account.api";
import { createAdminToolsApi } from "./admin/admin-tools.api";
import { createAdminApi } from "./admin/admin.api";
import { createCatalogueApi } from "./catalogue/catalogue.api";
import { createEnquiriesApi } from "./enquiries/enquiries.api";
import { createRequest, type TokenProvider } from "./http/request";
import { createNotificationsApi } from "./notifications/notifications.api";
import { createPriceChecksApi } from "./price-checks/price-checks.api";
import { createPricingApi } from "./pricing/pricing.api";
import { createQuoteAuditApi } from "./quote-audit/quote-audit.api";
import { createShowroomsApi } from "./showrooms/showrooms.api";

export function createLiveApi(baseUrl: string, fetchImpl?: typeof fetch, getToken?: TokenProvider) {
  const request = createRequest(baseUrl, fetchImpl, getToken);
  return {
    ...createPricingApi(request),
    ...createQuoteAuditApi(request),
    ...createShowroomsApi(request),
    ...createEnquiriesApi(request),
    ...createAccountApi(request),
    ...createNotificationsApi(request),
    ...createCatalogueApi(request),
    ...createAdminApi(request),
    ...createPriceChecksApi(request),
    ...createAdminToolsApi(request),
  };
}
