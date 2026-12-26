/**
 * SERVICE: a person's rights over their data: a copy of everything we hold, or closing
 * their account.
 *
 * Nothing is deleted (soft delete). Closing marks every row of theirs deleted and blanks the
 * details that identify them (one transaction), then locks their sign-in at Clerk. If the
 * lock fails, nothing identifying is left with us and retrying is safe (both steps are
 * idempotent). An admin can restore access by unlocking the account in Clerk.
 */
import type { Clock } from "../../../shared/utils/time.js";
import { SignInLockFailedError } from "../errors/account.errors.js";
import type {
  AccountClosure,
  IdentityProvider,
  PersonalDataExport,
  PersonalDataStore,
} from "../models/personal-data.model.js";

export class AccountService {
  constructor(
    private readonly store: PersonalDataStore,
    private readonly identity: IdentityProvider | null,
    private readonly clock: Clock,
    private readonly onLockError: (error: unknown) => void = () => undefined,
    /** Others are to be told (a test drive is off): the outbox has it. */
    private readonly onClosed: () => void = () => undefined,
  ) {}

  async exportData(userId: string): Promise<PersonalDataExport> {
    return {
      userId,
      exportedAt: this.clock().toISOString(),
      records: await this.store.export(userId),
    };
  }

  async closeAccount(userId: string): Promise<AccountClosure> {
    const softDeleted = await this.store.softDelete(userId);
    this.onClosed();
    if (!this.identity) return { userId, softDeleted, signInLocked: false };
    try {
      await this.identity.lockUser(userId);
    } catch (error) {
      this.onLockError(error);
      throw new SignInLockFailedError();
    }
    return { userId, softDeleted, signInLocked: true };
  }
}
