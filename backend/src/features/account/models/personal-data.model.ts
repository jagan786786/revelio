/**
 * MODEL: everything the API holds about one person, for export (right of access) and
 * erasure (right to erasure) under India's DPDP Act.
 */
export type PersonalDataExport = {
  userId: string;
  exportedAt: string;
  /** One entry per table that holds personal data, keyed by table name. */
  records: Record<string, unknown[]>;
};

export type ErasureReport = { userId: string; deleted: Record<string, number> };

// --- PORTS ----------------------------------------------------------------------------------

/** Where personal data is stored (met by Postgres). */
export interface PersonalDataStore {
  export(userId: string): Promise<Record<string, unknown[]>>;
  /** Deletes every row of this user, all or nothing. */
  erase(userId: string): Promise<Record<string, number>>;
}

/** Where the sign-in account lives (met by Clerk). Null when sign-in isn't configured. */
export interface IdentityProvider {
  deleteUser(userId: string): Promise<void>;
}
