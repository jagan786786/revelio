import { createBrowseApi } from "./browse/browse.api";
import { createDealersApi } from "./dealers/dealers.api";
import { createInventoryApi } from "./inventory/inventory.api";
import { createQuoteRequestsApi } from "./quote-requests/quote-requests.api";
import { createTestDrivesApi } from "./test-drives/test-drives.api";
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
import { createCostsApi } from "./costs/costs.api";
import { createMarketApi } from "./market/market.api";
import { createPurchaseReportsApi } from "./purchase-reports/purchase-reports.api";
import { createPriceReportsApi } from "./price-reports/price-reports.api";
import { createQuoteComparisonApi } from "./quote-comparison/quote-comparison.api";
import { createSavedQuotesApi } from "./saved-quotes/saved-quotes.api";
import { createWishlistApi } from "./wishlist/wishlist.api";
import { createShowroomsApi } from "./showrooms/showrooms.api";

export function createLiveApi(baseUrl: string, fetchImpl?: typeof fetch, getToken?: TokenProvider) {
  const request = createRequest(baseUrl, fetchImpl, getToken);
  return {
    ...createBrowseApi(request),
    ...createPricingApi(request),
    ...createQuoteAuditApi(request),
    ...createShowroomsApi(request),
    ...createEnquiriesApi(request),
    ...createAccountApi(request),
    ...createNotificationsApi(request),
    ...createCatalogueApi(request),
    ...createAdminApi(request),
    ...createPriceChecksApi(request),
    ...createCostsApi(request),
    ...createPriceReportsApi(request),
    ...createPurchaseReportsApi(request),
    ...createMarketApi(request),
    ...createQuoteComparisonApi(request),
    ...createSavedQuotesApi(request),
    ...createWishlistApi(request),
    ...createAdminToolsApi(request),
    ...createDealersApi(request),
    ...createInventoryApi(request),
    ...createQuoteRequestsApi(request),
    ...createTestDrivesApi(request),
  };
}
