import type { FastifyInstance } from "fastify";
import type { TeamController } from "../controllers/team.controller.js";

const ACCESS = { access: { permission: "team:manage", network: "admin" } } as const;
const WRITE = { ...ACCESS, rateLimit: { max: 20, timeWindow: "1 minute" } };

export function teamRoutes(app: FastifyInstance, controller: TeamController) {
  app.get("/v1/admin/team", { config: ACCESS }, controller.list);
  app.post("/v1/admin/team", { config: WRITE }, controller.add);
  app.put("/v1/admin/team/:userId", { config: WRITE }, controller.changeRole);
}
