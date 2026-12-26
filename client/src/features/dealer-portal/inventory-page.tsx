"use client";

import { DealerPage } from "./components/dealer-page";
import { StockList } from "./components/stock-list";

export function InventoryPage() {
  return (
    <DealerPage
      title="Stock"
      description="What you can deliver. Buyers see “in stock” or a waiting time, never how many."
      roles={["owner", "manager"]}
    >
      {(workplace) => <StockList branchId={workplace.branchId} />}
    </DealerPage>
  );
}
