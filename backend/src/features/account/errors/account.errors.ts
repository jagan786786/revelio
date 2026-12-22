/**
 * ERRORS: what the account feature can raise.
 */
import { DomainError } from "../../../shared/errors/problem.js";

/** The data is soft-deleted and blanked, but the sign-in couldn't be locked; retrying is safe. */
export class SignInLockFailedError extends DomainError {
  readonly code = "sign_in_lock_failed";
  readonly status = 502;
  constructor() {
    super("Your details are removed, but we couldn't lock your sign-in. Please try again.");
  }
}
