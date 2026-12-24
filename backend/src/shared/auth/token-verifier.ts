/**
 * Authentication with Clerk.
 *
 * Clerk signs a short-lived session token (a JWT) in the browser. The API never sees a
 * password: it only checks that token's signature, expiry and issuing origin, then reads the
 * user id and role from its claims. Roles live in the user's Clerk `publicMetadata` and are
 * copied into the token by a session-token template:
 *
 *     { "metadata": "{{user.public_metadata}}" }
 *
 * The rest of the app depends on `TokenVerifier`, not on Clerk, so tests use a fake and a
 * switch to another provider (Firebase, Auth0) only means writing another verifier.
 */
import { verifyToken, type ClerkClient, type User } from "@clerk/backend";

/** People who work on FairQuote. What each may do is in permissions.ts. */
export const STAFF_ROLES = ["admin", "editor", "support"] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];
/** "user": a buyer. */
export type Role = StaffRole | "user";

export const isStaff = (role: unknown): role is StaffRole =>
  STAFF_ROLES.some((staffRole) => staffRole === role);

export type Principal = {
  userId: string;
  role: Role;
  /** The Clerk session the token belongs to, so a sign-out revokes exactly this one. */
  sessionId: string | null;
};

export interface TokenVerifier {
  /** Resolves the caller, or rejects if the token is invalid, expired or not ours. */
  verify(token: string): Promise<Principal>;
}

export type ClerkVerifierOptions = {
  secretKey: string;
  /** Origins allowed to have issued the token, e.g. https://fairquote.in. Stops a token
   *  minted for another app on the same Clerk instance from being replayed here. */
  authorizedParties: string[];
  /** Optional PEM public key: verifies without fetching Clerk's JWKS over the network. */
  jwtKey?: string | undefined;
};

export class ClerkTokenVerifier implements TokenVerifier {
  constructor(private readonly options: ClerkVerifierOptions) {}

  async verify(token: string): Promise<Principal> {
    const claims: Record<string, unknown> = await verifyToken(token, {
      secretKey: this.options.secretKey,
      authorizedParties: this.options.authorizedParties,
      jwtKey: this.options.jwtKey,
    });
    if (typeof claims.sub !== "string") throw new Error("Session token has no subject");
    // A pending session has signed in but still owes a step (set up MFA, reset a password).
    // It must not reach the API until that step is done.
    if (claims.sts === "pending") throw new Error("Session is pending a required task");
    const metadata = claims.metadata as { role?: unknown } | undefined;
    return {
      userId: claims.sub,
      role: isStaff(metadata?.role) ? metadata.role : "user",
      sessionId: typeof claims.sid === "string" ? claims.sid : null,
    };
  }
}

/**
 * Locks a closed account at Clerk (the account feature's IdentityProvider). It BANS the user
 * (no sign-in, sessions revoked) and never deletes them, so an admin can restore access from
 * the Clerk dashboard. Lives here because this file is the API's only Clerk boundary.
 */
export class ClerkAccountLock {
  constructor(private readonly client: () => ClerkClient) {}

  async lockUser(userId: string): Promise<void> {
    await this.client().users.banUser(userId);
  }
}

export type TeamMember = {
  userId: string;
  name: string;
  email: string;
  role: Role;
  /** The last role change that took effect (its id in our log), so a lost answer can be settled. */
  roleChangeId: number | null;
};

/** Who has which role (the team feature's port). */
export interface TeamDirectory {
  listStaff(): Promise<TeamMember[]>;
  findByEmail(email: string): Promise<TeamMember | null>;
  findById(userId: string): Promise<TeamMember | null>;
  /** `changeId` is stored with the role, in the same write. */
  setRole(userId: string, role: Role, changeId: number): Promise<void>;
}

const CLERK_PAGE = 500;
/** Clerk can't filter by role, so staff are found by reading everyone; this bounds it. */
const CLERK_MAX_PAGES = 20;

/**
 * Roles in Clerk's public metadata, which only the server can write. Listing staff reads all
 * accounts, 500 per request: fine for an admin page up to 10,000 accounts. Past that, keep a
 * staff table fed by Clerk webhooks.
 */
export class ClerkTeamDirectory implements TeamDirectory {
  constructor(private readonly client: () => ClerkClient) {}

  async listStaff(): Promise<TeamMember[]> {
    const staff: TeamMember[] = [];
    // One page more than the limit, to tell exactly full from too many.
    for (let page = 0; page <= CLERK_MAX_PAGES; page++) {
      const { data } = await this.client().users.getUserList({
        limit: CLERK_PAGE,
        offset: page * CLERK_PAGE,
        orderBy: "+created_at",
      });
      if (page === CLERK_MAX_PAGES && data.length > 0) break;
      staff.push(...data.map(toTeamMember).filter((member) => isStaff(member.role)));
      if (data.length < CLERK_PAGE) return staff;
    }
    throw new Error("Too many accounts to look for staff one by one");
  }

  async findByEmail(email: string): Promise<TeamMember | null> {
    const { data } = await this.client().users.getUserList({ emailAddress: [email], limit: 1 });
    return data[0] ? toTeamMember(data[0]) : null;
  }

  async findById(userId: string): Promise<TeamMember | null> {
    const { data } = await this.client().users.getUserList({ userId: [userId], limit: 1 });
    return data[0] ? toTeamMember(data[0]) : null;
  }

  /** Merged into the metadata; null removes the key, leaving an ordinary buyer. */
  async setRole(userId: string, role: Role, changeId: number): Promise<void> {
    await this.client().users.updateUserMetadata(userId, {
      publicMetadata: { role: role === "user" ? null : role },
      privateMetadata: { roleChangeId: changeId }, // only the server can read it
    });
  }
}

function toTeamMember(user: User): TeamMember {
  const { role } = user.publicMetadata;
  const { roleChangeId } = user.privateMetadata;
  const email = user.primaryEmailAddress?.emailAddress ?? "";
  return {
    userId: user.id,
    name: [user.firstName, user.lastName].filter(Boolean).join(" ") || email,
    email,
    role: isStaff(role) ? role : "user",
    roleChangeId: typeof roleChangeId === "number" ? roleChangeId : null,
  };
}
