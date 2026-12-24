import { describe, expect, it } from "vitest";
import { useHttpApp } from "../../../../src/testing/http-app.js";

const { start, context } = useHttpApp();

describe("health probes", () => {
  it("answers both probes when the database is available", async () => {
    const app = await start();
    expect((await app.inject({ url: "/healthz" })).json()).toEqual({ status: "ok" });
    expect((await app.inject({ url: "/readyz" })).json()).toEqual({ status: "ready" });
  });
  it("reports not ready when the database is down", async () => {
    await start({ checkDatabase: () => Promise.reject(new Error("ECONNREFUSED")) });
    const response = await context().app.inject({ method: "GET", url: "/readyz" });

    expect(response.statusCode).toBe(503);
    expect(response.json()).toMatchObject({ code: "not_ready" });
  });

  it("has no /metrics until a token is set", async () => {
    const app = await start();
    expect((await app.inject({ url: "/metrics" })).statusCode).toBe(404);
  });
});
