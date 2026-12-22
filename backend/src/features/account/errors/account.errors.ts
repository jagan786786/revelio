/**
 * ERRORS: what the account feature can raise.
 */
import { DomainError } from "../../../shared/errors/problem.js";

/** Our data is erased, but the sign-in account couldn't be deleted; retrying is safe. */
export class IdentityDeletionFailedError extends DomainError {
  readonly code = "identity_deletion_failed";
  readonly status = 502;
  constructor() {
    super(
      "Your FairQuote data is deleted, but we couldn't close your sign-in account. Please try again.",
    );
  }
}
