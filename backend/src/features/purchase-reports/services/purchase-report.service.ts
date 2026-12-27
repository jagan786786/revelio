/** SERVICE: buyers tell what they paid, can take it back, and reviewers compare it with the invoice. */
import { payableOf } from "../../../shared/domain/benefits.js";
import { RetryKeyReusedError } from "../../../shared/errors/idempotency.js";
import { toPage } from "../../../shared/http/paging.js";
import { contentHash } from "../../../shared/utils/content-hash.js";
import { paise } from "../../../shared/utils/money.js";
import { todayInIndia, type Clock } from "../../../shared/utils/time.js";
import {
  AlreadyReportedError,
  FutureDateError,
  InvoiceCountedError,
  OwnPurchaseError,
  PurchaseReportMovedError,
  PurchaseReportNotFoundError,
  UnknownQuoteError,
} from "../errors/purchase-report.errors.js";
import type {
  Decision,
  PurchaseInput,
  PurchaseReport,
  PurchaseReportStatus,
  ReviewedReport,
  ShowroomChoice,
} from "../models/purchase-report.model.js";
import type { PurchaseReportRepository } from "../repositories/purchase-report.repository.js";

export const PAGE_SIZE = 25;

/** What compares with a quote: every charge, less the discount everybody gets. */
export function paidOf({ lines, discounts }: Pick<PurchaseInput, "lines" | "discounts">): number {
  return payableOf(
    lines.map(({ code, amountPaise }) => ({ code, amount: paise(amountPaise) })),
    discounts
      .filter((discount) => discount.kind === "cash")
      .map(({ amountPaise }) => ({
        ...({ kind: "cash_discount", description: "cash", conditions: null } as const),
        value: paise(amountPaise),
      })),
  );
}

export class PurchaseReportService {
  constructor(
    private readonly reports: PurchaseReportRepository,
    private readonly clock: Clock,
    /** Something was stored for the outbox. */
    private readonly deliver: () => void = () => undefined,
  ) {}

  async report(
    userId: string,
    key: string,
    input: PurchaseInput,
  ): Promise<{ report: PurchaseReport; created: boolean }> {
    const today = todayInIndia(this.clock());
    const { boughtOn, bookedOn, deliveredOn } = input;
    if ([boughtOn, bookedOn, deliveredOn].some((day) => day !== null && day > today)) {
      throw new FutureDateError();
    }
    const inputHash = contentHash(input);
    const paidPaise = paidOf(input);
    const stored = await this.reports.create({ ...input, userId, key, inputHash, paidPaise });
    if (stored === "unknown_quote") throw new UnknownQuoteError();
    if (stored === "reported") throw new AlreadyReportedError();
    if (stored.inputHash !== inputHash) throw new RetryKeyReusedError();
    return { report: stored.report, created: stored.created };
  }

  async listMine(
    userId: string,
    after: string | null,
  ): Promise<{ reports: PurchaseReport[]; nextAfter: string | null }> {
    const page = toPage(await this.reports.listMine(userId, after, PAGE_SIZE + 1), PAGE_SIZE);
    return { reports: page.items, nextAfter: page.nextAfter };
  }

  async withdraw(userId: string, reportId: string): Promise<void> {
    if (!(await this.reports.withdraw(userId, reportId))) throw new PurchaseReportNotFoundError();
    this.deliver();
  }

  showroomsFor(variantId: string): Promise<ShowroomChoice[]> {
    return this.reports.showroomsFor(variantId);
  }

  async listAll(
    status: PurchaseReportStatus | null,
    after: string | null,
  ): Promise<{ reports: ReviewedReport[]; nextAfter: string | null }> {
    const page = toPage(await this.reports.listAll(status, after, PAGE_SIZE + 1), PAGE_SIZE);
    return { reports: page.items, nextAfter: page.nextAfter };
  }

  async decide(decision: Decision): Promise<void> {
    if (decision.decision === "approved" && decision.invoiceDate > todayInIndia(this.clock())) {
      throw new FutureDateError();
    }
    const outcome = await this.reports.decide(decision);
    if (outcome === "not_found") throw new PurchaseReportNotFoundError();
    if (outcome === "moved") throw new PurchaseReportMovedError();
    if (outcome === "invoice_counted") throw new InvoiceCountedError();
    if (outcome === "own_entry") throw new OwnPurchaseError();
    this.deliver();
  }
}
