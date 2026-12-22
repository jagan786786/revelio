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
import { verifyToken, type ClerkClient } from "@clerk/backend";

export type Role = "admin" | "user";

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
      role: metadata?.role === "admin" ? "admin" : "user",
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
