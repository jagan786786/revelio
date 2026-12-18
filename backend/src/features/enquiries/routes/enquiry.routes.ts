/**
 * ROUTES (signed-in only):
 *   POST /v1/enquiries    contact a showroom, 10/min (Idempotency-Key required)
 *   GET  /v1/enquiries    my enquiries, newest first
 */
import type { FastifyInstance } from "fastify";
import { httpErrors } from "../../../shared/errors/http-errors.js";
import type { TokenVerifier } from "../../../shared/auth/token-verifier.js";
import { requireUser } from "../../../shared/middleware/auth.js";
import type { EnquiryController } from "../controllers/enquiry.controller.js";

export function enquiryRoutes(
  app: FastifyInstance,
  options: { controller: EnquiryController; verifier: TokenVerifier | null },
): void {
  const { controller, verifier } = options;
  if (verifier === null) {
    // Enquiries belong to a signed-in buyer: say sign-in is off rather than 404.
    const unavailable = () => {
      throw httpErrors.serviceUnavailable(
        "auth_unavailable",
        "Sign-in isn't configured on this server.",
      );
    };
    app.post("/v1/enquiries", unavailable);
    app.get("/v1/enquiries", unavailable);
    return;
  }
  app.post(
    "/v1/enquiries",
    {
      preHandler: requireUser(verifier),
      config: { rateLimit: { max: 10, timeWindow: "1 minute" } },
    },
    controller.create,
  );
  app.get("/v1/enquiries", { preHandler: requireUser(verifier) }, controller.listMine);
}
