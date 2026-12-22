/**
 * ADAPTER: the account feature's IdentityProvider, met by Clerk's Backend API. Closing an
 * account BANS the Clerk user (no sign-in, sessions revoked) and never deletes it, so an
 * admin can restore access from the Clerk dashboard.
 */
import type { ClerkClient } from "@clerk/backend";

export class ClerkIdentityProvider {
  constructor(private readonly client: () => ClerkClient) {}

  async lockUser(userId: string): Promise<void> {
    await this.client().users.banUser(userId);
  }
}
