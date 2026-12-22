/**
 * An EnquiryRepository in memory, with the same once-per-key rule as the Postgres one.
 */
import { randomUUID } from "node:crypto";
import type {
  AdminEnquiry,
  Enquiry,
  EnquiryStatus,
  EnquiryStatusChange,
  EnquiryStatusChanged,
  EnquirySummary,
  NewEnquiry,
  StatusChangeResult,
} from "../models/enquiry.model.js";
import type { EnquiryRepository } from "../repositories/enquiry.repository.js";

export class InMemoryEnquiryRepository implements EnquiryRepository {
  private readonly byKey = new Map<
    string,
    { userId: string; enquiry: Enquiry; consentedAt: string; statusChangedAt: string | null }
  >();

  constructor(
    private readonly offers: { id: number; showroomId: string; variantId: string }[] = [],
    /** Display names by id; an unknown id shows as itself. */
    private readonly names: {
      showrooms?: Record<string, string>;
      variants?: Record<string, string>;
    } = {},
  ) {}

  createOnce(input: NewEnquiry): Promise<{ enquiry: Enquiry; created: boolean }> {
    const key = `${input.userId}|${input.idempotencyKey}`;
    const existing = this.byKey.get(key);
    if (existing) return Promise.resolve({ enquiry: existing.enquiry, created: false });
    const { userId, idempotencyKey: _key, ...fields } = input;
    const enquiry: Enquiry = {
      ...fields,
      id: randomUUID(),
      status: "new",
      createdAt: new Date().toISOString(),
    };
    this.byKey.set(key, { userId, enquiry, consentedAt: enquiry.createdAt, statusChangedAt: null });
    return Promise.resolve({ enquiry, created: true });
  }

  listForUser(userId: string, limit: number): Promise<EnquirySummary[]> {
    return Promise.resolve(
      [...this.byKey.values()]
        .filter((entry) => entry.userId === userId)
        .map(({ enquiry }) => this.summary(enquiry))
        .reverse()
        .slice(0, limit),
    );
  }

  listAll(
    status: EnquiryStatus | null,
    after: string | null,
    limit: number,
  ): Promise<AdminEnquiry[]> {
    const newestFirst = [...this.byKey.values()].reverse();
    const start = newestFirst.findIndex((entry) => entry.enquiry.id === after) + 1;
    return Promise.resolve(
      newestFirst
        .slice(start)
        .filter((entry) => status === null || entry.enquiry.status === status)
        .map((entry) => this.admin(entry))
        .slice(0, limit),
    );
  }

  findStatusChange({
    enquiryId,
    status,
  }: EnquiryStatusChanged): Promise<EnquiryStatusChange | null> {
    const entry = [...this.byKey.values()].find((e) => e.enquiry.id === enquiryId);
    if (!entry) return Promise.resolve(null);
    const { showroomName, variantName } = this.summary(entry.enquiry);
    return Promise.resolve({ enquiryId, status, userId: entry.userId, showroomName, variantName });
  }

  changeStatus(
    enquiryId: string,
    to: EnquiryStatus,
    from: EnquiryStatus[],
  ): Promise<StatusChangeResult> {
    const entry = [...this.byKey.values()].find((e) => e.enquiry.id === enquiryId);
    if (!entry) return Promise.resolve({ outcome: "not_found" });
    if (!from.includes(entry.enquiry.status)) {
      return Promise.resolve({ outcome: "not_allowed", current: entry.enquiry.status });
    }
    entry.enquiry = { ...entry.enquiry, status: to };
    entry.statusChangedAt = new Date().toISOString();
    return Promise.resolve({
      outcome: "changed",
      enquiry: this.admin(entry),
      userId: entry.userId,
    });
  }

  private summary(enquiry: Enquiry): EnquirySummary {
    return {
      ...enquiry,
      showroomName: this.names.showrooms?.[enquiry.showroomId] ?? enquiry.showroomId,
      variantName: this.names.variants?.[enquiry.variantId] ?? enquiry.variantId,
    };
  }

  private admin(entry: {
    enquiry: Enquiry;
    consentedAt: string;
    statusChangedAt: string | null;
  }): AdminEnquiry {
    return {
      ...this.summary(entry.enquiry),
      consentedAt: entry.consentedAt,
      statusChangedAt: entry.statusChangedAt,
    };
  }

  offerMatches(offerId: number, showroomId: string, variantId: string): Promise<boolean> {
    return Promise.resolve(
      this.offers.some(
        (o) => o.id === offerId && o.showroomId === showroomId && o.variantId === variantId,
      ),
    );
  }
}
