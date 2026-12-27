import { beforeEach, describe, expect, it } from "vitest";
import { createIntegrationApp } from "../../../../src/testing/integration-app.js";

let api: Awaited<ReturnType<typeof createIntegrationApp>>;
beforeEach(async () => {
  api = await createIntegrationApp();
  return api.close;
});

// eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters
const admin = <T = Record<string, unknown>>(
  method: "GET" | "POST" | "PUT",
  path: string,
  body?: object,
) => api.call<T>("admin-token", method, `/v1/admin${path}`, body);

const CAR = "thar-lx-4wd-at";

describe("areas", () => {
  const place = { rtoCode: "TG-10", locality: "Secunderabad", latitude: 17.44, longitude: 78.5 };

  it("opens a new pincode for pricing at once, even if a buyer just tried it", async () => {
    const price = `/v1/fair-price?variantId=${CAR}&pincode=500003`;
    expect((await api.call("user-token", "GET", price)).status).toBe(404);
    expect((await admin("POST", "/pincodes", { pincode: "500003", ...place })).body.code).toBe(
      "unknown_rto",
    );
    const rto = { code: "TG-10", name: "Secunderabad", district: "Hyderabad" };
    expect((await admin("POST", "/rtos", rto)).body).toMatchObject({ stateCode: "TG" });
    const { code, ...rest } = rto;
    const inCity = await admin("PUT", `/rtos/${code}`, { ...rest, city: "Hyderabad" });
    expect(inCity.body).toMatchObject({ code, city: "Hyderabad" });
    expect((await admin("PUT", "/rtos/TG-99", rest)).status).toBeGreaterThanOrEqual(400);
    expect((await admin("POST", "/pincodes", { pincode: "500003", ...place })).status).toBe(201);
    expect((await api.call("user-token", "GET", price)).status).toBe(200);
  });

  it("refuses a second copy and a state without tax rules", async () => {
    const taken = { pincode: "500084", ...place, rtoCode: "TG-07" };
    expect((await admin("POST", "/pincodes", taken)).status).toBe(409);
    const karnataka = { code: "KA-01", name: "Koramangala", district: "Bengaluru" };
    expect((await admin("POST", "/rtos", karnataka)).body.code).toBe("unknown_state");
  });
});

describe("cars", () => {
  type Car = { id: string; name: string; isActive: boolean; pricedIn: string[] };
  const cars = async () => (await admin<{ data: Car[] }>("GET", "/variants")).body.data;

  it("hides a car from buyers at once, on every process, and brings it back", async () => {
    const car = (await cars()).find(({ id }) => id === "creta-sx-o");
    expect(car?.pricedIn).toEqual(["TG"]);
    const price = "/v1/fair-price?variantId=creta-sx-o&pincode=500084";
    const status = async () => (await api.call("user-token", "GET", price)).status;
    const change = { name: "SX(O)", fuel: "petrol", transmission: "manual" };

    expect(await status()).toBe(200);
    await admin("PUT", "/variants/creta-sx-o", { ...change, isActive: false });
    expect(await status()).toBe(404);
    expect((await cars()).find(({ id }) => id === "creta-sx-o")?.isActive).toBe(false);
    await admin("PUT", "/variants/creta-sx-o", { ...change, isActive: true });
    expect(await status()).toBe(200);
  });

  it("explains an unknown car", async () => {
    const body = { name: "X1", fuel: "petrol", transmission: "manual", isActive: true };
    expect((await admin("PUT", "/variants/no-such-car", body)).status).toBe(404);
  });
});

describe("showrooms", () => {
  it("refuses a save based on an old version", async () => {
    type Showroom = {
      id: string;
      version: number;
      emailConfirmed?: boolean;
      whatsappConfirmed?: boolean;
    };
    const list = await admin<{ data: Showroom[] }>("GET", "/showrooms");
    const found = list.body.data.find(({ id }) => id === "city-motors");
    const {
      id: _id,
      emailConfirmed: _e,
      whatsappConfirmed: _w,
      ...showroom
    } = found ?? { id: "", version: 0 };

    const first = await admin("PUT", "/showrooms/city-motors", { ...showroom, area: "Hitec City" });
    expect(first.body).toMatchObject({ version: showroom.version + 1 });
    const second = await admin("PUT", "/showrooms/city-motors", { ...showroom, area: "Old" });
    expect(second.body.code).toBe("showroom_changed");
    expect(second.status).toBe(409);
  });
});
