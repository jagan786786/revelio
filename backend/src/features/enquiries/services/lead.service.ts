/** SERVICE: a branch follows up the enquiries it got. */
import { toPage, type Page } from "../../../shared/http/paging.js";
import { LeadClosedError, LeadNotFoundError } from "../errors/lead.errors.js";
import type { Lead, LeadStep } from "../models/lead.model.js";
import type { LeadContact, LeadRepository } from "../repositories/lead.repository.js";

export const LEAD_PAGE_SIZE = 25;
export const EXPORT_LIMIT = 1_000;

export class LeadService {
  constructor(
    private readonly repository: LeadRepository,
    /** Somebody is to be told: the outbox has it. */
    private readonly onEvent: () => void = () => undefined,
  ) {}

  async list(userId: string, branchId: string, after: string | null): Promise<Page<Lead>> {
    const found = await this.repository.list(userId, branchId, after, LEAD_PAGE_SIZE + 1);
    return toPage(found, LEAD_PAGE_SIZE);
  }

  export(userId: string, branchId: string): Promise<Lead[]> {
    return this.repository.export(userId, branchId, EXPORT_LIMIT);
  }

  async get(userId: string, enquiryId: string): Promise<Lead> {
    const lead = await this.repository.find(userId, enquiryId);
    if (!lead) throw new LeadNotFoundError();
    return lead;
  }

  async viewContact(userId: string, enquiryId: string): Promise<LeadContact> {
    const contact = await this.repository.viewContact(userId, enquiryId);
    if (contact === "not_found") throw new LeadNotFoundError();
    if (contact === "closed") throw new LeadClosedError();
    this.onEvent();
    return contact;
  }

  async progress(userId: string, enquiryId: string, step: LeadStep): Promise<Lead> {
    if (!(await this.repository.progress(userId, enquiryId, step))) throw new LeadNotFoundError();
    this.onEvent();
    return this.get(userId, enquiryId);
  }

  async assign(userId: string, enquiryId: string, membershipId: string | null): Promise<void> {
    await this.repository.assign(userId, enquiryId, membershipId);
    this.onEvent();
  }
}
