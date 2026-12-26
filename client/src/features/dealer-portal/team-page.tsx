"use client";

import { DealerPage } from "./components/dealer-page";
import { TeamCard } from "./components/team-card";

export function TeamPage() {
  return (
    <DealerPage
      title="Team"
      description="Managers run the branch. Sales agents see only the requests, enquiries and test drives given to them."
      roles={["owner", "manager"]}
    >
      {(workplace) => <TeamCard workplace={workplace} />}
    </DealerPage>
  );
}
