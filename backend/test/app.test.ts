import { describe, expect, it } from "vitest";
import { useHttpApp } from "../src/testing/http-app.js";

const { start, context } = useHttpApp();

describe("operations", () => {
  it("keeps a valid incoming request id so logs join up", async () => {
    await start();
    const response = await context().app.inject({
      method: "GET",
      url: "/healthz",
      headers: { "x-request-id": "edge-1234abcd" },
    });
    expect(response.headers["x-request-id"]).toBe("edge-1234abcd");
  });

  it("answers unknown routes with a problem, not an HTML page", async () => {
    await start();
    const response = await context().app.inject({ method: "GET", url: "/wp-admin" });

    expect(response.statusCode).toBe(404);
    expect(response.json()).toMatchObject({ code: "route_not_found" });
  });
});
