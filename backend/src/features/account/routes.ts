/**
 * The signed-in caller, as the API sees them. The app calls this to confirm that the
 * session it holds is accepted here (same Clerk instance, allowed origin, not expired).
 * Profile fields (name, email) stay in Clerk; the API stores none of them yet.
 */
import type { FastifyInstance } from "fastify";
import { requireUser, type TokenVerifier } from "../../shared/http/auth.js";
import { ProblemError, sendProblem } from "../../shared/http/problem.js";

export type AccountRouteOptions = {
  verifier: TokenVerifier | null;
  rateLimitPerMinute: number;
};

export function accountRoutes(app: FastifyInstance, options: AccountRouteOptions): void {
  const { verifier } = options;
  const noStore = (reply: { header: (name: string, value: string) => unknown }) =>
    reply.header("cache-control", "private, no-store");

  if (verifier === null) {
    // Without Clerk configured there's no one to be: say so rather than 404.
    app.get("/v1/me", (request, reply) =>
      sendProblem(
        new ProblemError(503, "auth_unavailable", "Sign-in isn't configured on this server."),
        request,
        reply,
      ),
    );
    return;
  }

  app.get(
    "/v1/me",
    {
      preHandler: requireUser(verifier),
      config: { rateLimit: { max: options.rateLimitPerMinute, timeWindow: "1 minute" } },
    },
    (request, reply) => {
      noStore(reply);
      const principal = request.principal;
      // requireUser always sets it; this only satisfies the type.
      if (!principal)
        throw new ProblemError(401, "unauthenticated", "Sign in to use this endpoint.");
      const { userId, role, sessionId } = principal;
      return { userId, role, sessionId };
    },
  );
}
