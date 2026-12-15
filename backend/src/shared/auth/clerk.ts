/**
 * SINGLETON: the one Clerk connection for this process.
 *
 * Holds the Clerk settings, the token verifier every protected route uses, and (created on
 * first use) Clerk's Backend API client for user lookups. Clerk caches its signing keys
 * (JWKS) in memory, so with one instance per process the keys are fetched once and reused.
 * In production set CLERK_JWT_KEY: tokens are then verified with no network call at all,
 * so a cold start under load doesn't send a burst of key fetches to Clerk.
 *
 *   Clerk.init(config.clerk);          // server.ts, once
 *   Clerk.instance().verifier          // the TokenVerifier for requireUser / requireRole
 *   Clerk.instance().client            // Backend API (users, sessions), when needed
 *
 * As with the database, routes receive the verifier through their dependencies, so tests
 * pass a fake instead.
 */
import { createClerkClient, type ClerkClient } from "@clerk/backend";
import { ClerkTokenVerifier, type ClerkVerifierOptions } from "./token-verifier.js";

export class Clerk {
  private static current: Clerk | null = null;

  readonly verifier: ClerkTokenVerifier;
  private apiClient: ClerkClient | null = null;

  /** Private: the only way to get one is `init()`. */
  private constructor(private readonly options: ClerkVerifierOptions) {
    this.verifier = new ClerkTokenVerifier(options);
  }

  /** Sets Clerk up on the first call; later calls return the same instance. */
  static init(options: ClerkVerifierOptions): Clerk {
    if (Clerk.current) {
      if (!sameOptions(Clerk.current.options, options)) {
        throw new Error("Clerk is already initialised with different settings");
      }
      return Clerk.current;
    }
    Clerk.current = new Clerk(options);
    return Clerk.current;
  }

  /** The initialised instance. Throws if `init()` hasn't run (Clerk isn't configured). */
  static instance(): Clerk {
    if (!Clerk.current) throw new Error("Clerk.init() has not been called");
    return Clerk.current;
  }

  static isInitialised(): boolean {
    return Clerk.current !== null;
  }

  /** Forgets the instance. For tests. */
  static reset(): void {
    Clerk.current = null;
  }

  /** Clerk's Backend API client, created the first time it's needed. */
  get client(): ClerkClient {
    this.apiClient ??= createClerkClient({
      secretKey: this.options.secretKey,
      jwtKey: this.options.jwtKey,
    });
    return this.apiClient;
  }
}

function sameOptions(a: ClerkVerifierOptions, b: ClerkVerifierOptions): boolean {
  return (
    a.secretKey === b.secretKey &&
    a.jwtKey === b.jwtKey &&
    a.authorizedParties.length === b.authorizedParties.length &&
    a.authorizedParties.every((party, index) => party === b.authorizedParties[index])
  );
}
