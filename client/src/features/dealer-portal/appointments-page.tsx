"use client";

import { AppointmentsCard } from "./components/appointments-card";
import { DealerPage } from "./components/dealer-page";
import { DemoCarsCard } from "./components/demo-cars-card";

export function AppointmentsPage() {
  return (
    <DealerPage
      title="Test drives"
      description="Put up times for your demo cars. Buyers book them; no two get the same one."
    >
      {(workplace) => (
        <>
          <AppointmentsCard workplace={workplace} />
          {workplace.role !== "agent" && <DemoCarsCard branchId={workplace.branchId} />}
        </>
      )}
    </DealerPage>
  );
}
