"use client";

import { NeedsLiveApi } from "@/components/shared/needs-live-api";
import { PageHeader } from "@/components/shared/page-header";
import { RequirePermission } from "@/features/account";
import { isLiveApi } from "@/services/fairquote";
import { BookTestDrive } from "./components/book-test-drive";
import { MyTestDrives } from "./components/my-test-drives";

export function TestDrivesPage() {
  return (
    <>
      <PageHeader
        title="Test drives"
        description="Times that showrooms near you have put up. The one you book is yours alone."
      />
      {isLiveApi() ? (
        <RequirePermission permission="test-drives:own">
          <div className="space-y-6">
            <MyTestDrives />
            <BookTestDrive />
          </div>
        </RequirePermission>
      ) : (
        <NeedsLiveApi what="Booking a test drive" />
      )}
    </>
  );
}
