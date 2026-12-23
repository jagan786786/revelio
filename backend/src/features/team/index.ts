/**
 * FEATURE: team. Admins give people a role or take it away (team:manage, admin network).
 *   GET /v1/admin/team · POST /v1/admin/team · PUT /v1/admin/team/:userId
 * A changed role takes effect when the person's session token renews, within about a minute.
 */
import { z } from "zod";
import { STAFF_ROLES } from "../../shared/auth/token-verifier.js";
import { cacheControl } from "../../shared/http/cache.js";
import { defineFeature } from "../../shared/http/feature.js";
import { created, ok } from "../../shared/http/reply.js";
import { principalOf } from "../../shared/middleware/auth.js";
import { parseOrThrow } from "../../shared/validation/parse.js";
import type { TeamService } from "./services/team.service.js";

export { ActivityRoleLog, TeamService } from "./services/team.service.js";

export type TeamDependencies = { teamService: TeamService };

const ACCESS = { access: { permission: "team:manage", network: "admin" } } as const;
const WRITE = { ...ACCESS, rateLimit: { max: 20, timeWindow: "1 minute" } };

const newMemberBody = z.strictObject({ email: z.email(), role: z.enum(STAFF_ROLES) });
const memberParams = z.object({ userId: z.string().regex(/^user_[A-Za-z0-9]+$/) });
/** "user" takes staff access away; they keep their buyer account. */
const roleBody = z.strictObject({ role: z.enum([...STAFF_ROLES, "user"]) });

export const teamFeature = defineFeature<TeamDependencies>({
  name: "team",
  register: (app, { teamService }) => {
    app.get("/v1/admin/team", { config: ACCESS }, async (_request, reply) =>
      ok(reply, { data: await teamService.list() }, cacheControl.private),
    );

    app.post("/v1/admin/team", { config: WRITE }, async (request, reply) => {
      const { email, role } = parseOrThrow(newMemberBody, request.body);
      const { userId } = principalOf(request);
      return created(reply, await teamService.addByEmail(email, role, userId));
    });

    app.put("/v1/admin/team/:userId", { config: WRITE }, async (request, reply) => {
      const { userId } = parseOrThrow(memberParams, request.params);
      const { role } = parseOrThrow(roleBody, request.body);
      return ok(reply, await teamService.changeRole(userId, role, principalOf(request).userId));
    });
  },
});
