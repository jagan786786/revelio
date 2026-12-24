import { beforeEach, describe, expect, it } from "vitest";

import {
  fingerprint,
  resetStorageOwnerForTests,
  setStorageOwner,
  userLocalStorage,
  userSessionStorage,
} from "@/lib/user-storage";

describe("user-scoped browser storage", () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    resetStorageOwnerForTests();
  });

  it("stores nothing before anyone signs in", () => {
    userLocalStorage.set("workspace", "secret");
    expect(window.localStorage.length).toBe(0);
    expect(userLocalStorage.get("workspace")).toBeNull();
  });

  it("keeps a user's data across reloads, under a key that doesn't reveal their id", () => {
    setStorageOwner("user_alice");
    userLocalStorage.set("workspace", "alice's cars");
    resetStorageOwnerForTests(); // a reload
    expect(setStorageOwner("user_alice")).toBe(false);
    expect(userLocalStorage.get("workspace")).toBe("alice's cars");
    expect(Object.keys(window.localStorage).join(" ")).not.toContain("user_alice");
  });

  it("wipes the previous user's data when someone else signs in on this browser", () => {
    setStorageOwner("user_alice");
    userLocalStorage.set("workspace", "alice's cars");
    userSessionStorage.set("quote", "alice's quote");

    expect(setStorageOwner("user_bob")).toBe(true);
    expect(userLocalStorage.get("workspace")).toBeNull();
    expect(userSessionStorage.get("quote")).toBeNull();
    const everything = [
      ...Object.values(window.localStorage),
      ...Object.values(window.sessionStorage),
    ];
    expect(everything.join(" ")).not.toContain("alice");
  });

  it("wipes everything on sign-out, including pre-scoping keys", () => {
    window.localStorage.setItem("fairquote:workspace:v1", "{old}");
    window.localStorage.setItem("unrelated-site-setting", "kept");
    setStorageOwner("user_alice");
    userLocalStorage.set("workspace", "alice's cars");

    setStorageOwner(null);
    expect(window.localStorage.getItem("fairquote:workspace:v1")).toBeNull();
    expect(Object.keys(window.localStorage)).toEqual(["unrelated-site-setting"]);
  });

  it("fingerprints are stable and differ between users", () => {
    expect(fingerprint("user_alice")).toBe(fingerprint("user_alice"));
    expect(fingerprint("user_alice")).not.toBe(fingerprint("user_bob"));
  });
});
