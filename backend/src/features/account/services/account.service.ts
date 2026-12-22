/**
 * SERVICE: a person's rights over their data: a copy of everything we hold, or erasing it.
 *
 * Closing the sign-in account itself is done by the app through Clerk, which can ask the
 * person to confirm their password first; the app erases our data just before (erasure is
 * idempotent, so a retry after that confirmation is safe).
 */
import type { Clock } from "../../../shared/utils/time.js";
import type {
  ErasureReport,
  PersonalDataExport,
  PersonalDataStore,
} from "../models/personal-data.model.js";

export class AccountService {
  constructor(
    private readonly store: PersonalDataStore,
    private readonly clock: Clock,
  ) {}

  async exportData(userId: string): Promise<PersonalDataExport> {
    return {
      userId,
      exportedAt: this.clock().toISOString(),
      records: await this.store.export(userId),
    };
  }

  async eraseData(userId: string): Promise<ErasureReport> {
    return { userId, deleted: await this.store.erase(userId) };
  }
}
