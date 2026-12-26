/**
 * SERVICE: what dealers and their buyers are told, in words. container.ts looks up whom a stored event
 * is about and hands it over. Telling it twice adds nothing (dedupe key).
 */
import { timeInIndia } from "../../../shared/utils/time.js";
import type { NewNotification } from "../models/notification.model.js";
import type { NotificationService } from "./notification.service.js";

/** Those of a branch who should know. */
type Staff = { staff: string[]; branchId: string };

/** The page a branch's work is on. */
const WORK_PAGES = {
  quote_request: (branchId: string, id: string) =>
    `/dealer/requests?branch=${branchId}&request=${id}`,
  lead: (branchId: string, id: string) => `/dealer/leads?branch=${branchId}&lead=${id}`,
  test_drive: (branchId: string) => `/dealer/appointments?branch=${branchId}`,
} as const;
const WORK_NAMES = {
  quote_request: "a price request",
  lead: "an enquiry",
  test_drive: "a test drive",
} as const;
type WorkKind = keyof typeof WORK_PAGES;

type Change = "booked" | "moved" | "cancelled_by_buyer" | "cancelled_by_branch";
type TestDriveNews = {
  showroomName: string;
  variantName: string;
  startsAt: Date;
  reason: string | null;
};

export class DealerNews {
  constructor(private readonly notifications: Pick<NotificationService, "tell">) {}

  /** `key`: this very decision, about a dealership or one of its showrooms. */
  decided(
    key: string,
    status: string,
    news: { ownerId: string; name: string; reason: string | null },
  ): Promise<void> {
    return this.notifications.tell([news.ownerId], {
      kind: "dealership",
      ...decisionMessage(status, news.name, news.reason),
      link: "/dealer",
      dedupeKey: key,
    });
  }

  assigned(
    work: { kind: WorkKind; id: string; branchId: string; membershipId: string },
    worker: { userId: string; showroomName: string },
  ): Promise<void> {
    const { kind, id, branchId, membershipId } = work;
    return this.notifications.tell([worker.userId], {
      kind,
      title: `${worker.showroomName}: ${WORK_NAMES[kind]} is yours`,
      body: "It was given to you to handle.",
      link: WORK_PAGES[kind](branchId, id),
      dedupeKey: `assigned:${kind}:${id}:${membershipId}`,
    });
  }

  priceWanted(
    { staff, branchId }: Staff,
    asked: { responseId: string; variantName: string },
  ): Promise<void> {
    return this.notifications.tell(staff, {
      kind: "quote_request",
      title: `A buyer wants your price for the ${asked.variantName}`,
      body: "Answer before the deadline. You get their name and number if they choose you.",
      link: WORK_PAGES.quote_request(branchId, asked.responseId),
      dedupeKey: `quote_request:${asked.responseId}`,
    });
  }

  priceGiven(
    { responseId, version }: { responseId: string; version: number },
    news: { userId: string; requestId: string; showroomName: string; variantName: string },
  ): Promise<void> {
    return this.notifications.tell([news.userId], {
      kind: "quote_request",
      title: `${news.showroomName} ${version === 1 ? "gave you a price" : "changed its price"}`,
      body: `For the ${news.variantName}. They don't know who you are until you choose them.`,
      link: `/quote-requests?request=${news.requestId}`,
      dedupeKey: `quote_answer:${responseId}:${String(version)}`,
    });
  }

  /** An enquiry to a showroom that a dealer runs here. */
  newLead(
    { staff, branchId }: Staff,
    lead: { enquiryId: string; showroomName: string; variantName: string },
  ): Promise<void> {
    return this.notifications.tell(staff, {
      kind: "lead",
      title: `New enquiry about the ${lead.variantName}`,
      body: `A buyer asked ${lead.showroomName} to get in touch.`,
      link: WORK_PAGES.lead(branchId, lead.enquiryId),
      dedupeKey: `lead:${lead.enquiryId}`,
    });
  }

  saleReported(
    enquiryId: string,
    news: { userId: string; showroomName: string; variantName: string },
  ): Promise<void> {
    return this.notifications.tell([news.userId], {
      kind: "enquiry_update",
      title: `Did you buy from ${news.showroomName}?`,
      body: `They say that you bought the ${news.variantName} there. Tell us whether that's right.`,
      link: "/settings?tab=enquiries",
      dedupeKey: `sale:${enquiryId}`,
    });
  }

  async testDriveChanged(
    event: { testDriveId: string; version: number; change: Change },
    news: TestDriveNews & { userId: string },
    { staff, branchId }: Staff,
  ): Promise<void> {
    const key = `test_drive:${event.testDriveId}:${String(event.version)}`;
    const { buyer, branch } = testDriveMessages(event.change, news);
    const kind: NewNotification["kind"] = "test_drive";
    if (buyer) {
      const link = "/test-drives";
      await this.notifications.tell([news.userId], { kind, ...buyer, link, dedupeKey: key });
    }
    if (branch) {
      const link = WORK_PAGES.test_drive(branchId);
      await this.notifications.tell(staff, { kind, ...branch, link, dedupeKey: `${key}:branch` });
    }
  }
}

function decisionMessage(status: string, name: string, reason: string | null) {
  if (status === "approved") {
    return { title: `${name} is approved`, body: "See what you can do now on your Dealer page." };
  }
  return {
    title: status === "suspended" ? `${name} is suspended` : `${name} wasn't approved`,
    body: `Why: ${reason ?? "ask us"}`,
  };
}

type Message = { title: string; body: string };
function testDriveMessages(
  change: Change,
  { showroomName, variantName, startsAt, reason }: TestDriveNews,
): { buyer?: Message; branch?: Message } {
  const what = `${variantName}, ${timeInIndia(startsAt)}`;
  switch (change) {
    case "booked":
      return {
        buyer: { title: `Test drive booked at ${showroomName}`, body: `${what}.` },
        branch: { title: "New test drive", body: `${what}, at ${showroomName}.` },
      };
    case "moved":
      return {
        buyer: { title: `Test drive moved at ${showroomName}`, body: `Now: ${what}.` },
        branch: { title: "A test drive moved", body: `Now: ${what}, at ${showroomName}.` },
      };
    case "cancelled_by_buyer":
      return { branch: { title: "A buyer cancelled their test drive", body: `${what}.` } };
    case "cancelled_by_branch":
      return {
        buyer: {
          title: `${showroomName} cancelled your test drive`,
          body: `${what}. Why: ${reason ?? "they didn't say"}`,
        },
      };
  }
}
