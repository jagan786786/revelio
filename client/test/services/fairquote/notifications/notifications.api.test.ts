import { recordingFetch } from "@/services/fairquote/http/testing/fetch";
import { createLiveApi } from "@/services/fairquote/live-api";
import { expect, it } from "vitest";

it("marks all notifications read when no ids are given", async () => {
  const { calls, fetchImpl } = recordingFetch({ updated: 2 });
  const api = createLiveApi("https://api.test", fetchImpl);
  await api.markNotificationsRead();
  expect(calls[0]?.url).toBe("https://api.test/v1/notifications/read");
  expect(JSON.parse(String(calls[0]?.init?.body))).toEqual({});
});
