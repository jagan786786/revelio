/**
 * ADAPTER: the account feature's IdentityProvider, met by Clerk's Backend API.
 */
import type { ClerkClient } from "@clerk/backend";

export class ClerkIdentityProvider {
  constructor(private readonly client: () => ClerkClient) {}

  async deleteUser(userId: string): Promise<void> {
    await this.client().users.deleteUser(userId);
  }
}
