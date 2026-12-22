/**
 * SERVICE: a person's rights over their data: get a copy of everything, or delete their
 * account and everything with it.
 *
 * Deleting erases our data first (one transaction), then the sign-in account. If the second
 * step fails, nothing personal is left with us and the person can simply retry.
 */
import type { Clock } from "../../../shared/utils/time.js";
import { IdentityDeletionFailedError } from "../errors/account.errors.js";
import type {
  ErasureReport,
  IdentityProvider,
  PersonalDataExport,
  PersonalDataStore,
} from "../models/personal-data.model.js";

export class AccountService {
  constructor(
    private readonly store: PersonalDataStore,
    private readonly identity: IdentityProvider | null,
    private readonly clock: Clock,
    private readonly onIdentityError: (error: unknown) => void = () => undefined,
  ) {}

  async exportData(userId: string): Promise<PersonalDataExport> {
    return {
      userId,
      exportedAt: this.clock().toISOString(),
      records: await this.store.export(userId),
    };
  }

  async deleteAccount(userId: string): Promise<ErasureReport> {
    const deleted = await this.store.erase(userId);
    if (this.identity) {
      try {
        await this.identity.deleteUser(userId);
      } catch (error) {
        this.onIdentityError(error);
        throw new IdentityDeletionFailedError();
      }
    }
    return { userId, deleted };
  }
}
