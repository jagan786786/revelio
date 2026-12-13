import { beforeEach, describe, expect, it } from "vitest";

import {
  demoSession,
  initialsOf,
  resetSessionCache,
  sessionActions,
  type Session,
} from "./session-store";

const stored = () =>
  JSON.parse(window.localStorage.getItem("fairquote:session:v1") ?? "null") as Session | null;

describe("session store", () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetSessionCache();
  });

  it("saves profile changes for the next visit", () => {
    sessionActions.updateProfile({ ...demoSession.profile, name: "Sai Krishna" });
    const session = stored();

    expect(session?.status).toBe("signed-in");
    expect(session?.status === "signed-in" && session.profile.name).toBe("Sai Krishna");
  });

  it("forgets the profile on sign-out and ignores edits until signed in again", () => {
    sessionActions.signOut();
    sessionActions.updateProfile({ ...demoSession.profile, name: "Someone" });

    expect(stored()).toEqual({ status: "signed-out" });

    sessionActions.signInDemo();
    expect(stored()?.status).toBe("signed-in");
  });
});

describe("initialsOf", () => {
  it.each([
    ["Sai Krishna Kompelly", "SK"],
    ["Priya", "P"],
    ["  ", "?"],
  ])("%s → %s", (name, initials) => {
    expect(initialsOf(name)).toBe(initials);
  });
});
