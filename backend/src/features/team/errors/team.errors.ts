import { DomainError } from "../../../shared/errors/problem.js";

export class MemberNotFoundError extends DomainError {
  readonly code = "member_not_found";
  readonly status = 404;
  constructor() {
    super("No FairQuote account with that email. Ask them to sign up first, then add them.");
  }
}

/** So nobody locks themselves, or the last admin, out by mistake. */
export class OwnRoleError extends DomainError {
  readonly code = "own_role";
  readonly status = 409;
  constructor() {
    super("You can't change your own role. Ask another admin.");
  }
}
