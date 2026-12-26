import type { ApiRequest } from "../http/request";
import type { CarStock, Stock, StockCount } from "./inventory.types";

const stockOf = (branchId: string) =>
  `/v1/dealer/branches/${encodeURIComponent(branchId)}/inventory`;

export function createInventoryApi(request: ApiRequest) {
  return {
    async listStock(branchId: string): Promise<CarStock[]> {
      return (await request<{ data: CarStock[] }>(stockOf(branchId))).data;
    },
    saveStock: (branchId: string, variantId: string, count: StockCount) =>
      request<Stock>(`${stockOf(branchId)}/${encodeURIComponent(variantId)}`, count, {
        method: "PUT",
      }),
  };
}
