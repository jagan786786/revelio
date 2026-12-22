/**
 * MODEL: everything the API holds about one person, for export (right of access) and for
 * closing their account (right to erasure, done as soft delete + blanking their details)
 * under India's DPDP Act.
 */
export type PersonalDataExport = {
  userId: string;
  exportedAt: string;
  /** One entry per table that holds personal data, keyed by table name. */
  records: Record<string, unknown[]>;
};

export type AccountClosure = {
  userId: string;
  /** Rows soft-deleted (and records unlinked) per table. */
  softDeleted: Record<string, number>;
  /** The sign-in account was locked (false when sign-in isn't configured). */
  signInLocked: boolean;
};

// --- PORTS ----------------------------------------------------------------------------------

/** Where personal data is stored (met by Postgres). */
export interface PersonalDataStore {
  export(userId: string): Promise<Record<string, unknown[]>>;
  /** Soft-deletes every live row of this user and blanks their details, all or nothing. */
  softDelete(userId: string): Promise<Record<string, number>>;
}

/** Where the sign-in account lives (met by Clerk). Locking, never deleting. */
export interface IdentityProvider {
  /** Stops the person signing in and ends their sessions. Safe to repeat. */
  lockUser(userId: string): Promise<void>;
}
