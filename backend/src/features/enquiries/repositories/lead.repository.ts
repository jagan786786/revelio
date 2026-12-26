/** REPOSITORY (interface): enquiries, for the people of the branch they are for. */
import type { Lead, LeadStep } from "../models/lead.model.js";

export type LeadContact = { phone: string };

export interface LeadRepository {
  list(userId: string, branchId: string, after: string | null, limit: number): Promise<Lead[]>;
  /** The newest `limit`; that it was taken out is logged. */
  export(userId: string, branchId: string, limit: number): Promise<Lead[]>;
  find(userId: string, enquiryId: string): Promise<Lead | null>;
  /** Logged with who asked. The first look means that the showroom has it: the buyer is told. */
  viewContact(userId: string, enquiryId: string): Promise<LeadContact | "not_found" | "closed">;
  /** Doing it again changes nothing. */
  progress(userId: string, enquiryId: string, step: LeadStep): Promise<boolean>;
  assign(userId: string, enquiryId: string, membershipId: string | null): Promise<void>;
}
