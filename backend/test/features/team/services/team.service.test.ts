import { beforeEach, describe, expect, it } from "vitest";
import type {
  Role,
  TeamDirectory,
  TeamMember,
} from "../../../../src/shared/auth/token-verifier.js";
import type { RoleLog } from "../../../../src/features/team/repositories/role-log.repository.js";
import { TeamService } from "../../../../src/features/team/services/team.service.js";

const person = (userId: string, role: Role): TeamMember => ({
  userId,
  role,
  name: userId,
  email: `${userId}@fairquote.example`,
});

let people: TeamMember[];
/** What the log says, in order. */
let log: string[];
let refuse: boolean;
let team: TeamService;

const roleLog: RoleLog = {
  begin: (c) => {
    log.push(`begin ${c.by}: ${c.userId} ${c.from} > ${c.to}`);
    return Promise.resolve();
  },
  finish: (userId, to) => {
    log.push(`finish ${userId} ${to}`);
    return Promise.resolve();
  },
};

beforeEach(() => {
  people = [person("boss", "admin"), person("ravi", "editor"), person("buyer", "user")];
  log = [];
  refuse = false;
  const directory: TeamDirectory = {
    listStaff: () => Promise.resolve(people.filter((p) => p.role !== "user")),
    findByEmail: (email) => Promise.resolve(people.find((p) => p.email === email) ?? null),
    findById: (id) => Promise.resolve(people.find((p) => p.userId === id) ?? null),
    setRole: (id, role) => {
      if (refuse) return Promise.reject(new Error("sign-in provider is down"));
      log.push(`asked ${id} ${role}`);
      people = people.map((p) => (p.userId === id ? { ...p, role } : p));
      return Promise.resolve();
    },
  };
  team = new TeamService(directory, roleLog);
});

describe("TeamService", () => {
  it("adds someone who has an account, and logs it before and after asking", async () => {
    await team.addByEmail("buyer@fairquote.example", "support", "boss");
    expect((await team.list()).map((m) => m.userId)).toEqual(["boss", "buyer", "ravi"]);
    expect(log).toEqual([
      "begin boss: buyer user > support",
      "asked buyer support",
      "finish buyer support",
    ]);
  });

  it("explains an email without an account", async () => {
    await expect(team.addByEmail("no@one.example", "editor", "boss")).rejects.toMatchObject({
      code: "member_not_found",
    });
  });

  it("takes access away, but never lets anyone change their own role", async () => {
    await team.changeRole("ravi", "user", "boss");
    expect((await team.list()).map((m) => m.userId)).toEqual(["boss"]);
    await expect(team.changeRole("boss", "user", "boss")).rejects.toMatchObject({
      code: "own_role",
    });
  });

  it("only changes people who are already staff by id", async () => {
    await expect(team.changeRole("buyer", "admin", "boss")).rejects.toMatchObject({ status: 404 });
  });

  it("starts nothing new when the role stays the same, and says when sign-in is off", async () => {
    await team.changeRole("ravi", "editor", "boss");
    expect(log).toEqual(["finish ravi editor"]);
    await expect(new TeamService(null, roleLog).list()).rejects.toMatchObject({ status: 503 });
  });

  it("a change that couldn't be made stays in the log as asked for, never finished", async () => {
    refuse = true;
    await expect(team.changeRole("ravi", "admin", "boss")).rejects.toThrow("down");
    expect(log).toEqual(["begin boss: ravi editor > admin"]);
  });
});
