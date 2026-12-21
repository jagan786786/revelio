/**
 * An EnquiryRepository in memory, with the same once-per-key rule as the Postgres one.
 */
import { randomUUID } from "node:crypto";
import type { Enquiry, EnquirySummary, NewEnquiry } from "../models/enquiry.model.js";
import type { EnquiryRepository } from "../repositories/enquiry.repository.js";

export class InMemoryEnquiryRepository implements EnquiryRepository {
  private readonly byKey = new Map<string, { userId: string; enquiry: Enquiry }>();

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
    this.byKey.set(key, { userId, enquiry });
    return Promise.resolve({ enquiry, created: true });
  }

  listForUser(userId: string, limit: number): Promise<EnquirySummary[]> {
    return Promise.resolve(
      [...this.byKey.values()]
        .filter((entry) => entry.userId === userId)
        .map(({ enquiry }) => ({
          ...enquiry,
          showroomName: this.names.showrooms?.[enquiry.showroomId] ?? enquiry.showroomId,
          variantName: this.names.variants?.[enquiry.variantId] ?? enquiry.variantId,
        }))
        .reverse()
        .slice(0, limit),
    );
  }

  offerMatches(offerId: number, showroomId: string, variantId: string): Promise<boolean> {
    return Promise.resolve(
      this.offers.some(
        (o) => o.id === offerId && o.showroomId === showroomId && o.variantId === variantId,
      ),
    );
  }
}
