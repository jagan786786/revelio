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
  roleChangeId: null,
});

type Entry = { by: string; userId: string; to: Role; state: string };
let people: TeamMember[];
let entries: Entry[];
/** What the sign-in provider does with the next change. */
let provider: "works" | "refuses" | "loses the answer" | "is down";
let team: TeamService;

const log: RoleLog = {
  begin: ({ by, userId, to }) => {
    entries.push({ by, userId, to, state: "requested" });
    return Promise.resolve(entries.length);
  },
  close: (id, outcome) => {
    const entry = entries[id - 1];
    if (entry?.state === "requested") entry.state = outcome;
    return Promise.resolve();
  },
  openFor: () =>
    Promise.resolve(
      entries.flatMap(({ userId, state }, i) =>
        state === "requested"
          ? [
              {
                id: i + 1,
                userId,
                overtaken: entries.slice(i + 1).some((e) => e.userId === userId),
              },
            ]
          : [],
      ),
    ),
};
const states = () => entries.map(({ by, to, state }) => `${by} ${to}: ${state}`);

beforeEach(() => {
  people = [
    person("boss", "admin"),
    person("chief", "admin"),
    person("ravi", "editor"),
    person("buyer", "user"),
  ];
  entries = [];
  provider = "works";
  const directory: TeamDirectory = {
    listStaff: () => Promise.resolve(people.filter((p) => p.role !== "user")),
    findByEmail: (email) => Promise.resolve(people.find((p) => p.email === email) ?? null),
    findById: (id) =>
      provider === "is down"
        ? Promise.reject(new Error("down"))
        : Promise.resolve(people.find((p) => p.userId === id) ?? null),
    setRole: (id, role, roleChangeId) => {
      if (provider === "refuses" || provider === "is down") {
        return Promise.reject(new Error("refused"));
      }
      people = people.map((p) => (p.userId === id ? { ...p, role, roleChangeId } : p));
      return provider === "loses the answer"
        ? Promise.reject(new Error("timed out"))
        : Promise.resolve();
    },
  };
  team = new TeamService(directory, log);
});

describe("TeamService", () => {
  it("adds someone who has an account, and logs it", async () => {
    await team.addByEmail("buyer@fairquote.example", "support", "boss");
    expect((await team.list()).map((m) => m.userId)).toEqual(["boss", "buyer", "chief", "ravi"]);
    expect(states()).toEqual(["boss support: changed"]);
  });

  it("explains an email without an account", async () => {
    await expect(team.addByEmail("no@one.example", "editor", "boss")).rejects.toMatchObject({
      code: "member_not_found",
    });
  });

  it("takes access away, but never lets anyone change their own role", async () => {
    await team.changeRole("ravi", "user", "boss");
    expect((await team.list()).map((m) => m.userId)).toEqual(["boss", "chief"]);
    await expect(team.changeRole("boss", "user", "boss")).rejects.toMatchObject({
      code: "own_role",
    });
  });

  it("only changes people who are already staff by id", async () => {
    await expect(team.changeRole("buyer", "admin", "boss")).rejects.toMatchObject({ status: 404 });
  });

  it("logs nothing when the role stays the same, and says when sign-in is off", async () => {
    await team.changeRole("ravi", "editor", "boss");
    expect(entries).toEqual([]);
    await expect(new TeamService(null, log).list()).rejects.toMatchObject({ status: 503 });
  });
});

describe("the end of a role change", () => {
  it("two admins, one person: only the change that worked is logged as a success", async () => {
    provider = "refuses";
    await expect(team.changeRole("ravi", "support", "boss")).rejects.toThrow("refused");
    provider = "works";
    await team.changeRole("ravi", "support", "chief"); // the very same change, by someone else
    expect(states()).toEqual(["boss support: failed", "chief support: changed"]);
  });

  it("a change that worked but whose answer was lost is logged as made", async () => {
    provider = "loses the answer";
    await expect(team.changeRole("ravi", "admin", "boss")).rejects.toThrow("timed out");
    expect(states()).toEqual(["boss admin: changed"]);
  });

  it("while the provider is down it stays open, and is settled once it answers", async () => {
    entries.push({ by: "boss", userId: "ravi", to: "admin", state: "requested" });
    provider = "is down";
    await expect(team.settleInterrupted()).rejects.toThrow("down");
    expect(states()).toEqual(["boss admin: requested"]);
    provider = "works";
    expect(await team.settleInterrupted()).toBe(1);
    expect(states()).toEqual(["boss admin: failed"]);
  });

  it("says it can't tell when someone changed the role since", async () => {
    entries.push({ by: "boss", userId: "ravi", to: "admin", state: "requested" }); // a crash
    await team.changeRole("ravi", "support", "chief");
    await team.settleInterrupted();
    expect(states()).toEqual(["boss admin: unresolved", "chief support: changed"]);
  });
});
