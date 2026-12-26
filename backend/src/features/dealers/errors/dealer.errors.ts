/** ERRORS: what the dealers feature can raise. */
import { DomainError } from "../../../shared/errors/problem.js";

export class DealerNotFoundError extends DomainError {
  readonly code = "dealer_not_found";
  readonly status = 404;
  constructor(what = "dealer application") {
    super(`No such ${what}.`);
  }
}

export class AlreadyADealerError extends DomainError {
  readonly code = "already_applied";
  readonly status = 409;
  constructor() {
    super("You already have a dealership here. See the Dealer page for how it stands.");
  }
}

/** Somebody decided meanwhile, or it can't be decided this way from where it is. */
export class DecisionConflictError extends DomainError {
  readonly code = "decision_conflict";
  readonly status = 409;
  constructor(current: string) {
    super(
      `It is "${current}" now, or changed since you opened it. Reload the page and look again.`,
    );
  }
}

export class OwnApplicationError extends DomainError {
  readonly code = "own_application";
  readonly status = 403;
  constructor() {
    super("You can't decide about your own dealership. Ask another administrator.");
  }
}

export class ShowroomTakenError extends DomainError {
  readonly code = "showroom_taken";
  readonly status = 409;
  constructor(
    message = "This showroom already belongs to a dealer, or you have asked for it before.",
  ) {
    super(message);
  }
}

export class DealerNotApprovedError extends DomainError {
  readonly code = "dealer_not_approved";
  readonly status = 403;
  constructor() {
    super("Only the owner of an approved dealership can do this.");
  }
}

/** One answer for wrong, used, withdrawn and out of date: a guess learns nothing. */
export class InvitationNotValidError extends DomainError {
  readonly code = "invitation_not_valid";
  readonly status = 404;
  constructor() {
    super("This code doesn't work. It may have been used or be out of date: ask for a new one.");
  }
}

export class AlreadyAMemberError extends DomainError {
  readonly code = "already_a_member";
  readonly status = 409;
  constructor() {
    super("You already work at this branch.");
  }
}
