/**
 * ROUTES. The permission only says that signed-in people may ask; what they may do at a branch is in
 * their membership, checked in the database on every request (shared/database/branch-access.ts).
 *   POST   /v1/dealer-applications                      dealers:apply  apply (Idempotency-Key), 5/min
 *   GET    /v1/dealer                                   dealer:work    my dealership and workplaces
 *   POST   /v1/dealer/memberships                       dealer:work    join a branch with a code, 5/min
 *   GET    /v1/dealer/showrooms                         dealer:team    owner: showrooms to link
 *   POST   /v1/dealer/branches                          dealer:team    owner: ask for one
 *   GET    /v1/dealer/branches/:branchId/team           dealer:team    manager: who works here
 *   DELETE /v1/dealer/branches/:branchId/team/:membershipId            dealer:team  owner
 *   POST   /v1/dealer/branches/:branchId/invitations                   dealer:team  owner
 *   DELETE /v1/dealer/branches/:branchId/invitations/:invitationId     dealer:team  owner
 *   GET    /v1/dealer/branches/:branchId/report         dealer:work    manager: the branch's numbers
 *   GET    /v1/admin/dealer-applications                dealers:verify (admin network)
 *   POST   /v1/admin/dealer-applications/:dealerId/decision   dealers:verify (admin network)
 *   POST   /v1/admin/dealer-branches/:branchId/decision       dealers:verify (admin network)
 */
import type { FastifyInstance } from "fastify";
import type { DealerController } from "../controllers/dealer.controller.js";

const WORK = { access: { permission: "dealer:work" } } as const;
const TEAM = { access: { permission: "dealer:team" } } as const;
const VERIFY = { access: { permission: "dealers:verify", network: "admin" } } as const;
const perMinute = (max: number) => ({ rateLimit: { max, timeWindow: "1 minute" } });

export function dealerRoutes(
  app: FastifyInstance,
  { controller }: { controller: DealerController },
): void {
  app.post(
    "/v1/dealer-applications",
    { config: { access: { permission: "dealers:apply" }, ...perMinute(5) } },
    controller.apply,
  );
  app.get("/v1/dealer", { config: WORK }, controller.workspace);
  app.post("/v1/dealer/memberships", { config: { ...WORK, ...perMinute(5) } }, controller.join);
  app.get("/v1/dealer/showrooms", { config: TEAM }, controller.findShowrooms);
  app.post(
    "/v1/dealer/branches",
    { config: { ...TEAM, ...perMinute(20) } },
    controller.requestBranch,
  );

  const branch = "/v1/dealer/branches/:branchId";
  const write = { config: { ...TEAM, ...perMinute(30) } };
  app.get(`${branch}/team`, { config: TEAM }, controller.team);
  app.delete(`${branch}/team/:membershipId`, write, controller.removeMember);
  app.post(`${branch}/invitations`, write, controller.invite);
  app.delete(`${branch}/invitations/:invitationId`, write, controller.withdrawInvitation);
  app.get(`${branch}/report`, { config: WORK }, controller.report);

  const decide = { config: { ...VERIFY, ...perMinute(60) } };
  app.get("/v1/admin/dealer-applications", { config: VERIFY }, controller.listApplications);
  app.post("/v1/admin/dealer-applications/:dealerId/decision", decide, controller.decideDealer);
  app.post("/v1/admin/dealer-branches/:branchId/decision", decide, controller.decideBranch);
}
