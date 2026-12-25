/** SERVICE: buyers report a wrong amount; staff look into it and answer. */
import { randomInt } from "node:crypto";
import { RetryKeyReusedError } from "../../../shared/errors/idempotency.js";
import { toPage } from "../../../shared/http/paging.js";
import {
  PriceReportNotFoundError,
  ReportMovedError,
  UnknownSubjectError,
} from "../errors/price-report.errors.js";
import type {
  Answer,
  NewReport,
  PriceReport,
  ReportStatus,
  ReportSubject,
  StaffReport,
} from "../models/price-report.model.js";
import type { PriceReportRepository } from "../repositories/price-report.repository.js";

export const PAGE_SIZE = 25;
/** No 0/O or 1/I: buyers read it out on the phone. */
const LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export const newReference = () =>
  `R-${Array.from({ length: 8 }, () => LETTERS.charAt(randomInt(LETTERS.length))).join("")}`;

export class PriceReportService {
  constructor(
    private readonly reports: PriceReportRepository,
    /** Something was stored for the outbox. */
    private readonly deliver: () => void = () => undefined,
  ) {}

  async report(
    input: Omit<NewReport, "reference">,
  ): Promise<{ report: PriceReport; created: boolean }> {
    const stored = await this.reports.create({ ...input, reference: newReference() });
    if (!stored) throw new UnknownSubjectError();
    if (!stored.created && !sameReport(stored.report, input)) throw new RetryKeyReusedError();
    return stored;
  }

  async listMine(
    userId: string,
    after: string | null,
  ): Promise<{ reports: PriceReport[]; nextAfter: string | null }> {
    const page = toPage(await this.reports.listMine(userId, after, PAGE_SIZE + 1), PAGE_SIZE);
    return { reports: page.items, nextAfter: page.nextAfter };
  }

  async listAll(
    status: ReportStatus | null,
    after: string | null,
  ): Promise<{ reports: StaffReport[]; nextAfter: string | null }> {
    const page = toPage(await this.reports.listAll(status, after, PAGE_SIZE + 1), PAGE_SIZE);
    return { reports: page.items, nextAfter: page.nextAfter };
  }

  async answer(answer: Answer): Promise<void> {
    const outcome = await this.reports.answer(answer);
    if (outcome === "not_found") throw new PriceReportNotFoundError();
    if (outcome === "moved") throw new ReportMovedError();
    this.deliver();
  }
}

function sameReport(stored: PriceReport, input: Omit<NewReport, "reference">): boolean {
  return (
    stored.variantId === input.variantId &&
    stored.pincode === input.pincode &&
    stored.ownerType === input.ownerType &&
    stored.paymentMode === input.paymentMode &&
    sameSubject(stored, input.subject) &&
    stored.chargeCode === input.chargeCode &&
    stored.shownPaise === input.shownPaise &&
    stored.expectedPaise === input.expectedPaise &&
    stored.message === input.message
  );
}

function sameSubject({ offerId, savedQuote }: PriceReport, subject: ReportSubject): boolean {
  switch (subject.type) {
    case "fair_price":
      return offerId === null && savedQuote === null;
    case "showroom_quote":
      return offerId === subject.offerId;
    case "saved_quote":
      return savedQuote?.quoteId === subject.quoteId && savedQuote.version === subject.version;
  }
}
