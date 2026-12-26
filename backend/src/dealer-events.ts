/**
 * COMPOSITION: what dealers and their buyers are told. The dealers, quote-requests, enquiries and
 * test-drives features store events (ids only) with their changes; here each becomes in-app messages
 * for the people it is about, looked up at that moment. Repeating one adds nothing (dedupe key).
 */
import {
  BRANCH_DECIDED,
  branchDecidedEvent,
  DEALER_DECIDED,
  dealerDecidedEvent,
  type PostgresDealerRepository,
} from "./features/dealers/index.js";
import {
  SALE_REPORTED,
  saleReportedEvent,
  type PostgresLeadRepository,
} from "./features/enquiries/index.js";
import type { NotificationService } from "./features/notifications/index.js";
import {
  answeredEvent,
  QUOTE_ANSWERED,
  QUOTE_REQUESTED,
  requestedEvent,
  type PostgresQuoteRequestRepository,
} from "./features/quote-requests/index.js";
import {
  changedEvent,
  TEST_DRIVE_CHANGED,
  type PostgresTestDriveRepository,
  type TestDriveChange,
  type TestDriveNews,
} from "./features/test-drives/index.js";
import { WORK_ASSIGNED, workAssignedEvent } from "./shared/database/assign-work.js";
import { timeInIndia } from "./shared/utils/time.js";

type Sources = {
  dealers: PostgresDealerRepository;
  quoteRequests: PostgresQuoteRequestRepository;
  leads: PostgresLeadRepository;
  testDrives: PostgresTestDriveRepository;
  notifications: NotificationService;
};
type Handler = (payload: unknown) => Promise<void>;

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

export function dealerEventHandlers(sources: Sources): Record<string, Handler> {
  const { dealers, quoteRequests, leads, testDrives, notifications } = sources;
  return {
    [DEALER_DECIDED]: async (payload) => {
      const event = dealerDecidedEvent.parse(payload);
      const news = await dealers.dealerNews(event);
      if (!news) return;
      await notifications.tell([news.ownerId], {
        kind: "dealership",
        ...decisionMessage(event.status, news.name, news.reason),
        link: "/dealer",
        dedupeKey: `dealer:${event.dealerId}:${String(event.version)}`,
      });
    },
    [BRANCH_DECIDED]: async (payload) => {
      const event = branchDecidedEvent.parse(payload);
      const news = await dealers.branchNews(event);
      if (!news) return;
      await notifications.tell([news.ownerId], {
        kind: "dealership",
        ...decisionMessage(event.status, news.name, news.reason),
        link: "/dealer",
        dedupeKey: `branch:${event.branchId}:${String(event.version)}`,
      });
    },
    [WORK_ASSIGNED]: async (payload) => {
      const { kind, id, branchId, membershipId } = workAssignedEvent.parse(payload);
      const worker = await dealers.findWorker(membershipId, branchId);
      if (!worker) return;
      await notifications.tell([worker.userId], {
        kind,
        title: `${worker.showroomName}: ${WORK_NAMES[kind]} is yours`,
        body: "It was given to you to handle.",
        link: WORK_PAGES[kind](worker.branchId, id),
        dedupeKey: `assigned:${kind}:${id}:${membershipId}`,
      });
    },
    [QUOTE_REQUESTED]: async (payload) => {
      for (const asked of await quoteRequests.invited(requestedEvent.parse(payload))) {
        const { branchId, responseId, variantName } = asked;
        await notifications.tell(await dealers.staffToTell(branchId, null), {
          kind: "quote_request",
          title: `A buyer wants your price for the ${variantName}`,
          body: "Answer before the deadline. You get their name and number if they choose you.",
          link: WORK_PAGES.quote_request(branchId, responseId),
          dedupeKey: `quote_request:${responseId}`,
        });
      }
    },
    [QUOTE_ANSWERED]: async (payload) => {
      const event = answeredEvent.parse(payload);
      const news = await quoteRequests.answerNews(event);
      if (!news) return;
      await notifications.tell([news.userId], {
        kind: "quote_request",
        title: `${news.showroomName} ${event.version === 1 ? "gave you a price" : "changed its price"}`,
        body: `For the ${news.variantName}. They don't know who you are until you choose them.`,
        link: `/quote-requests?request=${news.requestId}`,
        dedupeKey: `quote_answer:${event.responseId}:${String(event.version)}`,
      });
    },
    [SALE_REPORTED]: async (payload) => {
      const { enquiryId } = saleReportedEvent.parse(payload);
      const news = await leads.news(enquiryId);
      if (!news) return;
      await notifications.tell([news.userId], {
        kind: "enquiry_update",
        title: `Did you buy from ${news.showroomName}?`,
        body: `They say that you bought the ${news.variantName} there. Tell us whether that's right.`,
        link: "/settings?tab=enquiries",
        dedupeKey: `sale:${enquiryId}`,
      });
    },
    [TEST_DRIVE_CHANGED]: async (payload) => {
      const event = changedEvent.parse(payload);
      const news = await testDrives.news(event);
      if (!news) return;
      const { branchId, assignedTo, userId } = news;
      const key = `test_drive:${event.testDriveId}:${String(event.version)}`;
      const { buyer, branch } = testDriveMessages(event.change, news);
      const kind = "test_drive";
      if (buyer) {
        await notifications.tell([userId], {
          kind,
          ...buyer,
          link: "/test-drives",
          dedupeKey: key,
        });
      }
      if (branch) {
        await notifications.tell(await dealers.staffToTell(branchId, assignedTo), {
          ...{ kind, ...branch, link: WORK_PAGES.test_drive(branchId) },
          dedupeKey: `${key}:branch`,
        });
      }
    },
  };
}

/** An enquiry to a showroom that a dealer runs here is a lead for its people. */
export async function tellBranchOfLead(
  { leads, dealers, notifications }: Pick<Sources, "leads" | "dealers" | "notifications">,
  enquiryId: string,
): Promise<void> {
  const news = await leads.news(enquiryId);
  if (!news) return;
  await notifications.tell(await dealers.staffToTell(news.branchId, news.assignedTo), {
    kind: "lead",
    title: `New enquiry about the ${news.variantName}`,
    body: `A buyer asked ${news.showroomName} to get in touch.`,
    link: WORK_PAGES.lead(news.branchId, enquiryId),
    dedupeKey: `lead:${enquiryId}`,
  });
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
  change: TestDriveChange,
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
