import type { FastifyRequest, FastifyReply } from "fastify";
import type { TeamMember } from "../../../shared/auth/token-verifier.js";
import type { TeamService } from "../services/team.service.js";
import { cacheControl } from "../../../shared/http/cache.js";
import { created, ok } from "../../../shared/http/reply.js";
import { principalOf } from "../../../shared/middleware/auth.js";
import { parseOrThrow } from "../../../shared/validation/parse.js";
import { memberParams, newMemberBody, roleBody } from "../dto/team.request.js";

const toMemberJson = ({ userId, name, email, role }: TeamMember) => ({ userId, name, email, role });

export class TeamController {
  constructor(private readonly service: TeamService) {}
  list = async (_request: FastifyRequest, reply: FastifyReply) =>
    ok(reply, { data: (await this.service.list()).map(toMemberJson) }, cacheControl.private);
  add = async (request: FastifyRequest, reply: FastifyReply) => {
    const { email, role } = parseOrThrow(newMemberBody, request.body);
    const { userId } = principalOf(request);
    return created(reply, toMemberJson(await this.service.addByEmail(email, role, userId)));
  };
  changeRole = async (request: FastifyRequest, reply: FastifyReply) => {
    const { userId } = parseOrThrow(memberParams, request.params);
    const { role } = parseOrThrow(roleBody, request.body);
    return ok(
      reply,
      toMemberJson(await this.service.changeRole(userId, role, principalOf(request).userId)),
    );
  };
}
