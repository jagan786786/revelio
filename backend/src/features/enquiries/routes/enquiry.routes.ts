/**
 * ROUTES:
 *   POST /v1/enquiries    enquiries:create, 10/min (Idempotency-Key required)
 *   GET  /v1/enquiries    enquiries:read-own (only the caller's own)
 */
import type { FastifyInstance } from "fastify";
import type { EnquiryController } from "../controllers/enquiry.controller.js";

export function enquiryRoutes(
  app: FastifyInstance,
  options: { controller: EnquiryController },
): void {
  const { controller } = options;
  app.post(
    "/v1/enquiries",
    {
      config: {
        access: { permission: "enquiries:create" },
        rateLimit: { max: 10, timeWindow: "1 minute" },
      },
    },
    controller.create,
  );
  app.get(
    "/v1/enquiries",
    { config: { access: { permission: "enquiries:read-own" } } },
    controller.listMine,
  );
}
