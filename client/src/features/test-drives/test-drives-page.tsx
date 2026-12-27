"use client";

import { CardSkeleton } from "@/components/shared/card-skeleton";
import { PageHeader } from "@/components/shared/page-header";
import { RequirePermission } from "@/features/account";
import { BookTestDrive } from "./components/book-test-drive";
import { MyTestDrives } from "./components/my-test-drives";

export function TestDrivesPage() {
  return (
    <>
      <PageHeader
        title="Test drives"
        description="Times that showrooms near you have put up. The one you book is yours alone."
      />
      <RequirePermission permission="test-drives:own" loading={<CardSkeleton label="Loading…" />}>
        <div className="space-y-6">
          <MyTestDrives />
          <BookTestDrive />
        </div>
      </RequirePermission>
    </>
  );
}
