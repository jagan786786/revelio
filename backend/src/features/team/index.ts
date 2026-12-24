/**
 * FEATURE: team. Admins give people a role or take it away (team:manage, admin network).
 *   GET /v1/admin/team · POST /v1/admin/team · PUT /v1/admin/team/:userId
 * A changed role takes effect when the person's session token renews, within about a minute.
 */
import { defineFeature } from "../../shared/http/feature.js";
import { TeamController } from "./controllers/team.controller.js";
import { teamRoutes } from "./routes/team.routes.js";
import type { TeamService } from "./services/team.service.js";
export { TeamService } from "./services/team.service.js";
export { ActivityRoleLog } from "./repositories/role-log.pg-repository.js";

export type TeamDependencies = { teamService: TeamService };
export const teamFeature = defineFeature<TeamDependencies>({
  name: "team",
  register(app, { teamService }) {
    teamRoutes(app, new TeamController(teamService));
  },
});
