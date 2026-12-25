/** REPOSITORY (interface): a buyer's saved quotes. Every method is scoped to one user. */
import type { NewVersion, SavedQuote, SavedQuoteSummary } from "../models/saved-quote.model.js";

export type Created = { id: string; version: number; inputHash: string; created: boolean };
export type Added =
  | { outcome: "added"; version: number }
  | { outcome: "stale"; currentVersion: number }
  | { outcome: "not_found" | "different_car" };

export interface SavedQuoteRepository {
  /** Saves it with its first version, or returns the one this key already made. */
  create(userId: string, key: string, name: string, first: NewVersion): Promise<Created>;
  /**
   * Adds the version after `expectedVersion`, if that is still the current one. A retry of the
   * request that made the current version is answered with it.
   */
  addVersion(
    userId: string,
    quoteId: string,
    expectedVersion: number,
    name: string,
    next: NewVersion,
  ): Promise<Added>;
  /** Newest first. */
  list(userId: string, after: string | null, limit: number): Promise<SavedQuoteSummary[]>;
  /** With the version asked for, or the current one. */
  find(userId: string, quoteId: string, version: number | null): Promise<SavedQuote | null>;
  /** Hides it with all its versions. False when there was none. */
  remove(userId: string, quoteId: string): Promise<boolean>;
}
