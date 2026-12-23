import { beforeEach, describe, expect, it } from "vitest";
import type { Role, TeamDirectory, TeamMember } from "../../../shared/auth/token-verifier.js";
import { TeamService, type RoleLog } from "./team.service.js";

const person = (userId: string, role: Role): TeamMember => ({
  userId,
  role,
  name: userId,
  email: `${userId}@fairquote.example`,
});

let people: TeamMember[];
let changes: Parameters<RoleLog["roleChanged"]>[0][];
let team: TeamService;

beforeEach(() => {
  people = [person("boss", "admin"), person("ravi", "editor"), person("buyer", "user")];
  changes = [];
  const directory: TeamDirectory = {
    listStaff: () => Promise.resolve(people.filter((p) => p.role !== "user")),
    findByEmail: (email) => Promise.resolve(people.find((p) => p.email === email) ?? null),
    findById: (id) => Promise.resolve(people.find((p) => p.userId === id) ?? null),
    setRole: (id, role) => {
      people = people.map((p) => (p.userId === id ? { ...p, role } : p));
      return Promise.resolve();
    },
  };
  team = new TeamService(directory, {
    roleChanged: (change) => {
      changes.push(change);
      return Promise.resolve();
    },
  });
});

describe("TeamService", () => {
  it("adds someone who has an account, and logs it", async () => {
    await team.addByEmail("buyer@fairquote.example", "support", "boss");
    expect((await team.list()).map((m) => m.userId)).toEqual(["boss", "buyer", "ravi"]);
    expect(changes).toEqual([{ by: "boss", userId: "buyer", from: "user", to: "support" }]);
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

  it("logs nothing when the role stays the same, and says when sign-in is off", async () => {
    await team.changeRole("ravi", "editor", "boss");
    expect(changes).toEqual([]);
    await expect(
      new TeamService(null, { roleChanged: () => Promise.resolve() }).list(),
    ).rejects.toMatchObject({ status: 503 });
  });
});
