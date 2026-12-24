import { beforeEach, describe, expect, it, vi } from "vitest";

const config = vi.hoisted(() => ({ apiBaseUrl: "https://api.test" as string | null }));
vi.mock("@/config/api-base-url", () => config);

const send = vi.fn<typeof fetch>();
let reportError: (error: unknown) => void;
beforeEach(async () => {
  vi.resetModules();
  vi.stubGlobal("fetch", send);
  send.mockReset().mockResolvedValue(new Response(null, { status: 204 }));
  config.apiBaseUrl = "https://api.test";
  ({ reportError } = await import("@/lib/report-error"));
});
const sent = () => send.mock.calls.map(([, init]) => JSON.parse(init?.body as string) as object);

describe("reportError", () => {
  it("tells the API what broke and on which page, without the query", () => {
    window.history.pushState(null, "", "/compare?pincode=500084");
    reportError(Object.assign(new TypeError("x is undefined"), { digest: "42" }));
    expect(send.mock.calls[0]?.[0]).toBe("https://api.test/v1/app-errors");
    expect(sent()[0]).toMatchObject({ kind: "TypeError", page: "/compare", digest: "42" });
  });

  it("keeps what the error says to itself, and sends the places in our code", () => {
    const error = new Error("Ravi Teja, 98490 12345, isn't a number");
    error.stack = `${error.message}\n at ravi (https://fairquote.in/_next/static/chunks/0a-b.js:1:23)`;
    window.history.pushState(null, "", "/ravi-teja");
    reportError(error);
    expect(sent()[0]).toEqual({
      kind: "Error",
      page: "other",
      places: ["_next/static/chunks/0a-b.js:1:23"],
    });
  });

  it("sends React's number for an error, which its built version has instead of a text", () => {
    reportError(new Error("Minified React error #418; visit https://react.dev/errors/418"));
    expect(sent()[0]).toMatchObject({ reactCode: 418 });
  });

  it("sends an error once, and stops after five", () => {
    for (let i = 0; i < 3; i++) reportError(new Error("same"));
    expect(send).toHaveBeenCalledTimes(1);
    for (let i = 0; i < 20; i++) reportError(new Error(`another ${String(i)}`));
    expect(send).toHaveBeenCalledTimes(5);
  });

  it("skips what isn't ours: extensions, other sites' scripts, a page being left", () => {
    const extension = new Error("oops");
    extension.stack = "at chrome-extension://abc/x.js:1";
    const left = Object.assign(new Error("cancelled"), { name: "AbortError" });
    for (const error of [extension, "Script error.", left]) reportError(error);
    expect(send).not.toHaveBeenCalled();
  });

  it("copes with anything thrown, no network and the demo", async () => {
    send.mockRejectedValue(new TypeError("offline"));
    expect(() => [undefined, null, 7, {}].forEach(reportError)).not.toThrow();
    await Promise.resolve();
    send.mockClear();
    config.apiBaseUrl = null;
    reportError(new Error("on the demo"));
    expect(send).not.toHaveBeenCalled();
  });
});
