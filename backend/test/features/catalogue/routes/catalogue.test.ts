import { describe, expect, it } from "vitest";
import { useHttpApp } from "../../../../src/testing/http-app.js";

const { start, call } = useHttpApp();
const showroom = {
  brand: "Mahindra",
  name: "Metro Motors",
  address: "Plot 12, Miyapur X Roads",
  area: "Miyapur",
  pincode: "500084",
  phone: "040 2345 6789",
  whatsapp: "98490 12345",
  email: "",
  website: "",
  openingHours: "9:30–19:30",
};

describe("admin catalogue", () => {
  it("adds a showroom with an id from its name and area, placed at the pincode's centre", async () => {
    await start();
    const created = await call("POST", "/v1/admin/showrooms", "admin-token", showroom);
    expect(created.statusCode).toBe(201);
    expect(created.json()).toMatchObject({
      id: "metro-motors-miyapur",
      phone: "+914023456789",
      whatsapp: "+919849012345",
      email: null,
      latitude: 17.46,
      isActive: true,
    });
    expect((await call("POST", "/v1/admin/showrooms", "admin-token", showroom)).statusCode).toBe(
      409,
    );

    const list = await call("GET", "/v1/admin/showrooms", "admin-token");
    expect(list.headers["cache-control"]).toBe("private, no-store");
    expect(list.json<{ data: { id: string }[] }>().data.map((s) => s.id)).toEqual([
      "metro-motors-miyapur",
    ]);
  });

  it("edits and deactivates a showroom; unknown ids and pincodes are explained", async () => {
    await start();
    await call("POST", "/v1/admin/showrooms", "admin-token", showroom);
    const edited = await call("PUT", "/v1/admin/showrooms/metro-motors-miyapur", "admin-token", {
      ...showroom,
      isActive: false,
    });
    expect(edited.json()).toMatchObject({ isActive: false });
    expect(
      (await call("PUT", "/v1/admin/showrooms/nowhere", "admin-token", showroom)).statusCode,
    ).toBe(404);
    const badPin = await call("POST", "/v1/admin/showrooms", "admin-token", {
      ...showroom,
      pincode: "110001",
    });
    expect(badPin.json()).toMatchObject({ code: "unknown_pincode" });
  });

  it("rejects bad contact details with the field named", async () => {
    await start();
    const response = await call("POST", "/v1/admin/showrooms", "admin-token", {
      ...showroom,
      phone: "12",
      website: "http://insecure.example",
    });
    expect(response.statusCode).toBe(400);
    const paths = response.json<{ errors: { path: string }[] }>().errors.map((e) => e.path);
    expect(paths).toEqual(expect.arrayContaining(["phone", "website"]));
  });

  it("adds a car once", async () => {
    await start();
    const car = {
      brand: "Mahindra",
      model: "Thar Roxx",
      name: "MX1",
      fuel: "diesel",
      transmission: "manual",
    };
    const created = await call("POST", "/v1/admin/variants", "admin-token", car);
    expect(created.statusCode).toBe(201);
    expect(created.json()).toMatchObject({ id: "thar-roxx-mx1" });
    expect((await call("POST", "/v1/admin/variants", "admin-token", car)).statusCode).toBe(409);
  });
});
