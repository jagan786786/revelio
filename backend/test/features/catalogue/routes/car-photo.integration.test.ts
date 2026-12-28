/** A real photo of a car: only with its author and licence, and gone when it is taken down. */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createIntegrationApp } from "../../../../src/testing/integration-app.js";
import { emptyJpeg } from "../../../../src/features/catalogue/testing/jpeg.js";

const THAR = "thar-lx-4wd-at";
const URL = `/v1/admin/variants/${THAR}/photo`;
let api: Awaited<ReturnType<typeof createIntegrationApp>>;
beforeAll(async () => {
  api = await createIntegrationApp({ CORS_ALLOWED_ORIGINS: "https://app.example" });
});
beforeEach(() => api.call("admin-token", "DELETE", URL));
afterAll(() => api.close());

type Photo = { id: string; width: number; author: string };
const image = emptyJpeg(1200, 800);
const photo = {
  image: image.toString("base64"),
  author: "A. Photographer",
  licence: "cc-by-sa-4.0",
  sourceUrl: "https://commons.wikimedia.org/wiki/File:Thar.jpg",
};
const upload = (more: object = {}, token = "admin-token") =>
  api.call<Photo>(token, "PUT", URL, { ...photo, ...more });
const shown = async () => {
  const { body } = await api.call<{ data: { variant: { id: string }; photo: Photo | null }[] }>(
    ...(["", "GET", "/v1/cars?pincode=500084"] as const),
  );
  return body.data.find(({ variant }) => variant.id === THAR)?.photo;
};
const load = (id: string, headers: Record<string, string> = {}) =>
  api.app.inject({ method: "GET", url: `/v1/car-photos/${id}`, headers });

describe("a photo", () => {
  it("is shown with its author to everybody, as the very bytes that were uploaded", async () => {
    expect(await shown()).toBeNull();
    const { status, body } = await upload();
    expect(status, JSON.stringify(body)).toBe(200);
    const { image: _picture, ...credit } = photo;
    expect(await shown()).toEqual({ ...credit, id: body.id, width: 1200, height: 800 });

    const picture = await load(body.id);
    expect(picture.headers["content-type"]).toBe("image/jpeg");
    expect(picture.headers["x-content-type-options"]).toBe("nosniff");
    expect(picture.rawPayload.equals(image)).toBe(true);
  });

  it("can be loaded by our app from another address, and by no other site", async () => {
    const { body } = await upload();
    const crossSite = { "sec-fetch-site": "cross-site" };
    const ours = await load(body.id, { ...crossSite, origin: "https://app.example" });
    expect(ours.statusCode).toBe(200);
    expect(ours.headers["access-control-allow-origin"]).toBe("https://app.example");
    expect((await load(body.id, crossSite)).statusCode).toBe(403);
  });

  it("is replaced by the next one; the old one is kept, and served to nobody", async () => {
    const first = await upload();
    const second = await upload({ author: "B. Photographer" });
    expect(await shown()).toMatchObject({ id: second.body.id, author: "B. Photographer" });
    expect((await load(first.body.id)).statusCode).toBe(404);
    const { rows } = await api.pool.query(
      "SELECT removed_at IS NULL AS shown FROM car_photos WHERE id = ANY($1) ORDER BY shown",
      [[first.body.id, second.body.id]],
    );
    expect(rows).toEqual([{ shown: false }, { shown: true }]);
  });

  it("disappears when it is taken down", async () => {
    const { body } = await upload();
    expect((await api.call("admin-token", "DELETE", URL)).status).toBe(204);
    expect(await shown()).toBeNull();
    expect((await load(body.id)).statusCode).toBe(404);
    expect((await api.call("admin-token", "DELETE", URL)).status).toBe(404);
  });

  it("stays one, when two people upload at the same moment", async () => {
    const replies = await Promise.all([1, 2, 3, 4].map(() => upload()));
    expect(replies.map(({ status }) => status)).toEqual([200, 200, 200, 200]);
    const { rows } = await api.pool.query<{ shown: number }>(
      "SELECT count(*)::int AS shown FROM car_photos WHERE removed_at IS NULL",
    );
    expect(rows[0]?.shown).toBe(1);
  });
});

describe("what is refused", () => {
  it.each([
    ["no author", { author: " " }, 400],
    ["a licence that forbids business use", { licence: "cc-by-nc-4.0" }, 400],
    ["a free licence without the page it is on", { sourceUrl: null }, 400],
    ["permission without saying whose", { licence: "permission", sourceUrl: null }, 400],
    ["a page that isn't https", { sourceUrl: "javascript:alert(1)" }, 400],
    ["something that isn't a photo", { image: Buffer.from("<svg/>").toString("base64") }, 422],
    ["a tiny one", { image: emptyJpeg(320, 200).toString("base64") }, 422],
    ["a huge one", { image: emptyJpeg(9000, 6000).toString("base64") }, 422],
    ["a heavy one", { image: emptyJpeg(1200, 800, 420_000).toString("base64") }, 422],
  ])("%s", async (_what, more, expected) => {
    expect((await upload(more)).status).toBe(expected);
    expect(await shown()).toBeNull();
  });

  it("a buyer can't upload one", async () => {
    expect((await upload({}, "user-token")).status).toBe(403);
  });

  it("our own needs no page, and permission needs who gave it", async () => {
    expect((await upload({ licence: "own", sourceUrl: null })).status).toBe(200);
    const permitted = await upload({
      ...{ licence: "permission", sourceUrl: null, author: "Mahindra" },
      permission: "Email of 2 January 2027",
    });
    expect(permitted.status).toBe(200);
    // Who allowed it is for us.
    expect(JSON.stringify(await shown())).not.toContain("Email of");
  });
});
