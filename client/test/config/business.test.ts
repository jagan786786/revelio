import { afterEach, expect, it, vi } from "vitest";

const DETAILS = {
  NEXT_PUBLIC_BUSINESS_NAME: "Example Motors",
  NEXT_PUBLIC_BUSINESS_ADDRESS: "1 Example Road",
  NEXT_PUBLIC_GRIEVANCE_OFFICER: "A. Person",
  NEXT_PUBLIC_GRIEVANCE_EMAIL: "privacy@example.com",
};
const load = async (env: Record<string, string>) => {
  vi.resetModules();
  for (const [name, value] of Object.entries(env)) vi.stubEnv(name, value);
  return (await import("@/config/business")).business;
};
afterEach(() => vi.unstubAllEnvs());

it("needs all four details before the legal pages exist", async () => {
  expect(await load(DETAILS)).toMatchObject({ name: "Example Motors", contactPerson: "A. Person" });
  expect(await load({ ...DETAILS, NEXT_PUBLIC_GRIEVANCE_OFFICER: " " })).toBeNull();
});
