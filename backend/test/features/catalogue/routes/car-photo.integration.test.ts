/** Real photos of a car: only with author and licence, in their order, and gone when taken down. */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createIntegrationApp } from "../../../../src/testing/integration-app.js";
import { emptyJpeg } from "../../../../src/features/catalogue/testing/jpeg.js";

const THAR = "thar-lx-4wd-at";
let api: Awaited<ReturnType<typeof createIntegrationApp>>;
beforeAll(async () => {
  api = await createIntegrationApp({ CORS_ALLOWED_ORIGINS: "https://app.example" });
});
beforeEach(() => api.pool.query("UPDATE car_photos SET removed_at = now()"));
afterAll(() => api.close());

type Photo = { id: string; view: string; part: string | null; author: string };
const image = emptyJpeg(1200, 800);
const photo = {
  ...{ image: image.toString("base64"), view: "exterior", part: "front" },
  ...{ author: "A. Photographer", licence: "cc-by-sa-4.0" },
  sourceUrl: "https://commons.wikimedia.org/wiki/File:Thar.jpg",
};
const { part: _part, ...partless } = photo;
/** 24 pictures of 800 by 500, four in a row. */
const spin = {
  ...{ ...partless, view: "spin-exterior", frames: 24 },
  image: emptyJpeg(3200, 3000).toString("base64"),
};
const send = (body: object, token = "admin-token") =>
  api.call<Photo>(token, "POST", `/v1/admin/variants/${THAR}/photos`, body);
const upload = (more: object = {}) => send({ ...photo, ...more });
const gallery = async () =>
  (await api.call<{ data: Photo[] }>("", "GET", `/v1/variants/${THAR}/photos`)).body.data;
const parts = async () => (await gallery()).map(({ view, part }) => part ?? view);
/** The one that stands for the car in every list. */
const inList = async () => {
  const { body } = await api.call<{ data: { variant: { id: string }; photo: Photo | null }[] }>(
    ...(["", "GET", "/v1/cars?pincode=500084"] as const),
  );
  return body.data.find(({ variant }) => variant.id === THAR)?.photo;
};
const change = (method: "PUT" | "DELETE", path: string) =>
  api.call("admin-token", method, `/v1/admin/car-photos/${path}`);
const load = (id: string, headers: Record<string, string> = {}) =>
  api.app.inject({ method: "GET", url: `/v1/car-photos/${id}`, headers });

describe("the photos of a car", () => {
  it("are shown with their author to everybody, as the very bytes that were uploaded", async () => {
    expect(await inList()).toBeNull();
    const { status, body } = await upload();
    expect(status, JSON.stringify(body)).toBe(201);
    const { image: _picture, ...about } = photo;
    const shown = { ...about, id: body.id, frames: null, width: 1200, height: 800 };
    expect(await gallery()).toEqual([shown]);
    expect(await inList()).toEqual(shown);

    const picture = await load(body.id);
    expect(picture.headers["content-type"]).toBe("image/jpeg");
    expect(picture.headers["x-content-type-options"]).toBe("nosniff");
    expect(picture.rawPayload.equals(image)).toBe(true);
  });

  it("come outside, inside, then all round, each in the order they were added", async () => {
    await upload({ view: "interior", part: "dashboard" });
    expect(await inList()).toBeNull(); // an inside photo doesn't stand for a car
    expect((await send(spin)).status).toBe(201);
    await upload({ part: "side" });
    await upload({ part: "rear" });
    await upload({ view: "interior", part: "rear-seats" });
    expect(await parts()).toEqual(["side", "rear", "dashboard", "rear-seats", "spin-exterior"]);
  });

  it("can be put first, which is then the one in the lists", async () => {
    await upload({ part: "side" });
    const front = await upload({ part: "front" });
    expect(await inList()).toMatchObject({ part: "side" });
    expect((await change("PUT", `${front.body.id}/first`)).status).toBe(204);
    expect(await parts()).toEqual(["front", "side"]);
    expect(await inList()).toMatchObject({ part: "front" });
  });

  it("disappear when they are taken down, and stay stored", async () => {
    const { body } = await upload();
    expect((await change("DELETE", body.id)).status).toBe(204);
    expect(await gallery()).toEqual([]);
    expect((await load(body.id)).statusCode).toBe(404);
    expect((await change("DELETE", body.id)).status).toBe(404);
    expect((await change("PUT", `${body.id}/first`)).status).toBe(404);
    const { rowCount } = await api.pool.query("SELECT 1 FROM car_photos WHERE id = $1", [body.id]);
    expect(rowCount).toBe(1);
  });

  it("have one view all round at a time, also when two people upload one at once", async () => {
    const replies = await Promise.all([1, 2, 3, 4].map(() => send(spin)));
    expect(replies.map(({ status }) => status)).toEqual([201, 201, 201, 201]);
    await send({ ...spin, view: "spin-interior" });
    expect(await parts()).toEqual(["spin-exterior", "spin-interior"]);
  });

  it("are 40 at most, also when many are uploaded at once", async () => {
    await upload();
    await api.pool.query(
      `INSERT INTO car_photos (model_id, view, part, position, image, width, height, author, licence,
                               created_by)
       SELECT model_id, view, part, position + n, image, width, height, author, 'own', created_by
         FROM car_photos, generate_series(1, 37) AS n WHERE removed_at IS NULL`,
    );
    const replies = await Promise.all([1, 2, 3, 4].map(() => upload()));
    expect(replies.map(({ status }) => status).sort()).toEqual([201, 201, 422, 422]);
    expect((await send(spin)).status).toBe(201); // counted apart
  });

  it("can be loaded by our app from another address, and by no other site", async () => {
    const { body } = await upload();
    const crossSite = { "sec-fetch-site": "cross-site" };
    const ours = await load(body.id, { ...crossSite, origin: "https://app.example" });
    expect(ours.statusCode).toBe(200);
    expect(ours.headers["access-control-allow-origin"]).toBe("https://app.example");
    expect((await load(body.id, crossSite)).statusCode).toBe(403);
  });
});

describe("what is refused", () => {
  const jpeg = (...size: Parameters<typeof emptyJpeg>) => ({
    image: emptyJpeg(...size).toString("base64"),
  });
  it.each([
    ["no author", { author: " " }, 400],
    ["a licence that forbids business use", { licence: "cc-by-nc-4.0" }, 400],
    ["a free licence without the page it is on", { sourceUrl: null }, 400],
    ["permission without saying whose", { licence: "permission", sourceUrl: null }, 400],
    ["a page that isn't https", { sourceUrl: "javascript:alert(1)" }, 400],
    ["a dashboard outside", { part: "dashboard" }, 400],
    ["no part", { part: null }, 400],
    ["something that isn't a photo", { image: Buffer.from("<svg/>").toString("base64") }, 422],
    ["a tiny one", jpeg(320, 200), 422],
    ["a huge one", jpeg(9000, 6000), 422],
    ["a heavy one", jpeg(1200, 800, 420_000), 422],
  ])("%s", async (_what, more, expected) => {
    expect((await upload(more)).status).toBe(expected);
    expect(await gallery()).toEqual([]);
  });

  it.each([
    ["five pictures", { frames: 5 }, 400],
    ["no number of pictures", { frames: null }, 400],
    ["pictures that don't fit", jpeg(3200, 3001), 422],
  ])("a 360° view with %s", async (_what, more, expected) => {
    expect((await send({ ...spin, ...more })).status).toBe(expected);
  });

  it("a buyer can't upload one", async () => {
    expect((await send(photo, "user-token")).status).toBe(403);
  });

  it("our own needs no page, and permission needs who gave it", async () => {
    expect((await upload({ licence: "own", sourceUrl: null })).status).toBe(201);
    const permitted = await upload({
      ...{ licence: "permission", sourceUrl: null, author: "Mahindra" },
      permission: "Email of 2 January 2027",
    });
    expect(permitted.status).toBe(201);
    // Who allowed it is for us.
    expect(JSON.stringify(await gallery())).not.toContain("Email of");
  });
});
