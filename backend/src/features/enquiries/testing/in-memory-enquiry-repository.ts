/**
 * An EnquiryRepository in memory, with the same once-per-key rule as the Postgres one.
 */
import { randomUUID } from "node:crypto";
import type {
  AdminEnquiry,
  Enquiry,
  EnquiryDetail,
  EnquiryNote,
  EnquiryStatusChange,
  EnquiryStatusChanged,
  EnquirySummary,
  InboxFilter,
  NewEnquiry,
  StatusChangeResult,
  StatusMove,
} from "../models/enquiry.model.js";
import type { EnquiryRepository } from "../repositories/enquiry.repository.js";

export class InMemoryEnquiryRepository implements EnquiryRepository {
  private readonly byKey = new Map<
    string,
    {
      userId: string;
      enquiry: Enquiry;
      consentedAt: string;
      statusChangedAt: string | null;
      closeReason: StatusMove["closeReason"];
      notes: EnquiryNote[];
    }
  >();

  private readonly purchases = new Map<string, boolean>();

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
    this.byKey.set(key, {
      userId,
      enquiry,
      consentedAt: enquiry.createdAt,
      statusChangedAt: null,
      closeReason: null,
      notes: [],
    });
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
    { status, search, showroomId }: InboxFilter,
    after: string | null,
    limit: number,
  ): Promise<AdminEnquiry[]> {
    const newestFirst = [...this.byKey.values()].reverse();
    const start = newestFirst.findIndex((entry) => entry.enquiry.id === after) + 1;
    return Promise.resolve(
      newestFirst
        .slice(start)
        .filter(
          ({ enquiry }) =>
            (status === null || enquiry.status === status) &&
            (showroomId === null || enquiry.showroomId === showroomId) &&
            (search === null || enquiry.buyerName.toLowerCase().includes(search.toLowerCase())),
        )
        .map((entry) => this.admin(entry))
        .slice(0, limit),
    );
  }

  findForAdmin(enquiryId: string): Promise<AdminEnquiry | null> {
    const entry = this.find(enquiryId);
    return Promise.resolve(entry ? this.admin(entry) : null);
  }

  findDetail(enquiryId: string): Promise<EnquiryDetail | null> {
    const entry = this.find(enquiryId);
    return Promise.resolve(
      entry ? { enquiry: this.admin(entry), notes: entry.notes, events: [] } : null,
    );
  }

  answerPurchase(enquiryId: string, userId: string, bought: boolean): Promise<boolean> {
    if (this.find(enquiryId)?.userId !== userId) return Promise.resolve(false);
    this.purchases.set(enquiryId, bought);
    return Promise.resolve(true);
  }

  viewPhone(enquiryId: string): Promise<string | null> {
    return Promise.resolve(this.find(enquiryId)?.enquiry.phone ?? null);
  }

  async viewForWhatsApp(
    enquiryId: string,
    _by: string,
    check: (enquiry: AdminEnquiry) => void,
  ): Promise<AdminEnquiry | null> {
    const enquiry = await this.findForAdmin(enquiryId);
    if (enquiry) check(enquiry);
    return enquiry;
  }

  addNote(enquiryId: string, body: string, by: string): Promise<EnquiryNote | null> {
    const entry = this.find(enquiryId);
    if (!entry) return Promise.resolve(null);
    const note = { id: entry.notes.length + 1, body, by, at: new Date() };
    entry.notes.push(note);
    return Promise.resolve(note);
  }

  private find(enquiryId: string) {
    return [...this.byKey.values()].find((entry) => entry.enquiry.id === enquiryId);
  }

  findStatusChange({
    enquiryId,
    status,
  }: EnquiryStatusChanged): Promise<EnquiryStatusChange | null> {
    const entry = this.find(enquiryId);
    if (!entry) return Promise.resolve(null);
    const { showroomName, variantName } = this.summary(entry.enquiry);
    return Promise.resolve({ enquiryId, status, userId: entry.userId, showroomName, variantName });
  }

  changeStatus(
    enquiryId: string,
    { to, from, closeReason }: StatusMove,
  ): Promise<StatusChangeResult> {
    const entry = this.find(enquiryId);
    if (!entry) return Promise.resolve({ outcome: "not_found" });
    if (!from.includes(entry.enquiry.status)) {
      return Promise.resolve({ outcome: "not_allowed", current: entry.enquiry.status });
    }
    entry.enquiry = { ...entry.enquiry, status: to };
    entry.statusChangedAt = new Date().toISOString();
    entry.closeReason = closeReason;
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
      saleReportedAt: null,
      purchaseAnswer: this.purchases.get(enquiry.id) ?? null,
    };
  }

  private admin(entry: {
    enquiry: Enquiry;
    consentedAt: string;
    statusChangedAt: string | null;
    closeReason: StatusMove["closeReason"];
  }): AdminEnquiry {
    return {
      ...this.summary(entry.enquiry),
      consentedAt: entry.consentedAt,
      statusChangedAt: entry.statusChangedAt,
      closeReason: entry.closeReason,
      showroomEmailFailed: false,
      leftToTeam: false,
      showroomContact: {
        phone: "+914023456700",
        whatsapp: null,
        email: null,
        emailConfirmed: false,
        whatsappConfirmed: false,
      },
    };
  }

  /** These two are tested on Postgres (enquiry-forwarding.integration.test.ts). */
  forward(): Promise<null> {
    return Promise.reject(new Error("forward needs a database"));
  }

  recordBounce(): Promise<void> {
    return Promise.reject(new Error("recordBounce needs a database"));
  }

  offerMatches(offerId: number, showroomId: string, variantId: string): Promise<boolean> {
    return Promise.resolve(
      this.offers.some(
        (o) => o.id === offerId && o.showroomId === showroomId && o.variantId === variantId,
      ),
    );
  }
}
