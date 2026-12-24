import { afterEach } from "vitest";
import { createTestApp, bearer } from "./test-app.js";

/** Each suite owns its apps. Also close every instance if a test starts several. */
export function useHttpApp() {
  type Context = Awaited<ReturnType<typeof createTestApp>>;
  let current: Context;
  const instances: Context[] = [];
  async function start(...args: Parameters<typeof createTestApp>) {
    current = await createTestApp(...args);
    instances.push(current);
    return current.app;
  }
  afterEach(async () => {
    for (const { app } of instances.splice(0)) await app.close();
  });
  type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  const call = (method: Method, url: string, token: string, payload?: unknown, headers = {}) =>
    current.app.inject({
      method,
      url,
      headers: { ...bearer(token), ...headers },
      payload: payload as object,
    });

  return { start, call, context: () => current };
}
