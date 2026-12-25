import { DomainError } from "./problem.js";

/** The same Idempotency-Key was used before for something else: a bug in the caller. */
export class RetryKeyReusedError extends DomainError {
  readonly code = "idempotency_key_reused";
  readonly status = 422;
  constructor() {
    super("This Idempotency-Key was already used for a different request. Use a new key.");
  }
}
