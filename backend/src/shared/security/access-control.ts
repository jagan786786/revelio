/**
 * ACCESS CONTROL: one policy enforcement point for every route (secure by default).
 *
 * Each route declares who may call it in its options:
 *
 *   app.get("/v1/variants", { config: { access: PUBLIC } }, handler);
 *   app.post("/v1/enquiries", { config: { access: { permission: "enquiries:create" } } }, handler);
 *   app.post("/v1/admin/…", { config: { access: { permission: "prices:publish", network: "admin" } } }, handler);
 *
 * - A route that declares nothing makes the server refuse to start, so no endpoint can be
 *   exposed by forgetting a guard.
 * - Permission routes need a valid session (401) whose role grants the permission (403).
 * - `network: "admin"` also limits the route to ADMIN_ALLOWED_CIDRS when that is set
 *   (an office or VPN range): a stolen admin session is useless from anywhere else.
 * - On a public route a valid session is noted, not required: it only means the caller is
 *   rate limited as themselves instead of by an IP address they share with others.
 * - Without Clerk configured, permission routes answer 503 instead of disappearing.
 */
import { BlockList, isIP } from "node:net";
import type { FastifyInstance, FastifyRequest } from "fastify";
import { httpErrors } from "../errors/http-errors.js";
import { authenticateRequest, identifyCaller } from "../middleware/auth.js";
import { can, type Permission } from "../auth/permissions.js";
import type { TokenVerifier } from "../auth/token-verifier.js";

export type Access =
  | { readonly public: true }
  | {
      readonly permission: Permission;
      readonly network?: "admin";
      /** Also allowed for a closed account (only closing it again, which is idempotent). */
      readonly allowClosedAccount?: true;
    };

/**
 * Which accounts are closed (met by the account feature). Checked on every signed-in request,
 * because a sign-in token issued just before closing stays valid for up to a minute.
 */
export interface ClosedAccounts {
  isClosed(userId: string): Promise<boolean>;
}

/** Anyone may call it (still rate limited and isolated from other sites). */
export const PUBLIC: Access = Object.freeze({ public: true });

declare module "fastify" {
  interface FastifyContextConfig {
    access?: Access;
  }
}

export type AccessControlOptions = {
  verifier: TokenVerifier | null;
  /** CIDR ranges ("10.0.0.0/8", "2001:db8::/32") allowed to reach admin routes; empty = any. */
  adminNetworks: readonly string[];
  /** Null skips the check (no database, e.g. some tests). */
  closedAccounts: ClosedAccounts | null;
};

/** Parses CIDRs into a BlockList; throws on a malformed range (config is checked at boot). */
export function networkList(cidrs: readonly string[]): BlockList | null {
  if (cidrs.length === 0) return null;
  const list = new BlockList();
  for (const cidr of cidrs) {
    const [address = "", prefixText = ""] = cidr.split("/");
    const family = isIP(address);
    const prefix = Number(prefixText);
    const max = family === 4 ? 32 : 128;
    if (family === 0 || !Number.isInteger(prefix) || prefix < 0 || prefix > max) {
      throw new Error(`Invalid CIDR in ADMIN_ALLOWED_CIDRS: "${cidr}"`);
    }
    list.addSubnet(address, prefix, family === 4 ? "ipv4" : "ipv6");
  }
  return list;
}

function inNetwork(list: BlockList, ip: string): boolean {
  // "::ffff:10.0.0.5" is an IPv4 client on a dual-stack socket.
  const address = ip.startsWith("::ffff:") ? ip.slice(7) : ip;
  const family = isIP(address);
  return family !== 0 && list.check(address, family === 4 ? "ipv4" : "ipv6");
}

export function registerAccessControl(app: FastifyInstance, options: AccessControlOptions): void {
  const adminNetwork = networkList(options.adminNetworks);

  // Secure by default: every route must say who may call it. CORS preflights are the only
  // exception (they carry no credentials and run no handler).
  app.addHook("onRoute", (route) => {
    const methods = Array.isArray(route.method) ? route.method : [route.method];
    if (methods.every((method) => method === "OPTIONS" || method === "HEAD")) return;
    const config = route.config;
    if (!config?.access) {
      throw new Error(
        `${methods.join(",")} ${route.url} declares no access policy (config.access)`,
      );
    }
  });

  app.addHook("preHandler", async (request: FastifyRequest) => {
    const access = request.routeOptions.config.access;
    if (!access || "public" in access) {
      const caller = options.verifier && (await identifyCaller(options.verifier, request));
      if (caller) request.principal = caller;
      return;
    }

    if (access.network === "admin" && adminNetwork && !inNetwork(adminNetwork, request.ip)) {
      request.log.warn(
        { ip: request.ip, url: request.url },
        "admin route from outside the admin network",
      );
      throw httpErrors.forbidden("Admin endpoints can only be used from the admin network.");
    }
    if (options.verifier === null) {
      throw httpErrors.serviceUnavailable(
        "auth_unavailable",
        "Sign-in isn't configured on this server.",
      );
    }
    const principal = await authenticateRequest(options.verifier, request);
    if (!can(principal.role, access.permission)) {
      request.log.warn({ userId: principal.userId, permission: access.permission }, "forbidden");
      throw httpErrors.forbidden();
    }
    if (
      !access.allowClosedAccount &&
      options.closedAccounts &&
      (await options.closedAccounts.isClosed(principal.userId))
    ) {
      throw httpErrors.forbidden("This account is closed.");
    }
    request.principal = principal;
  });
}
