/**
 * ROUTES (public one first; the rest catalogue:manage, admin network only):
 *   GET  /v1/coverage                      where we have prices, for which cars
 *   GET  /v1/states                        the states a buyer can choose, and how many cars have a price
 *   GET  /v1/places?q=&state=              places by name, district or pincode
 *   GET  /v1/places/:pincode               one of them
 *   POST /v1/nearest-pincode               the pincode closest to a point
 *   GET  /v1/admin/showrooms               every showroom, active or not
 *   POST /v1/admin/showrooms               add a showroom
 *   PUT  /v1/admin/showrooms/:showroomId   edit (or deactivate) a showroom
 *   POST /v1/admin/showrooms/:showroomId/email-check             send a code to its address
 *   POST /v1/admin/showrooms/:showroomId/email-check/confirm     the code it read out
 *   POST /v1/admin/showrooms/:showroomId/whatsapp-check          state how its number was checked
 *        (these need showroom-contacts:confirm)
 *   GET  /v1/admin/variants                every car, offered or not
 *   POST /v1/admin/variants                add a car we can price
 *   PUT  /v1/admin/variants/:variantId     edit or hide a car
 *   GET  /v1/variants/:variantId/photos    every photo of a car's model (public)
 *   GET  /v1/car-photos/:photoId           one of them, the picture (public)
 *   POST /v1/admin/variants/:variantId/photos   add one, or a 360° view
 *   PUT  /v1/admin/car-photos/:photoId/first    show it first
 *   DELETE /v1/admin/car-photos/:photoId        take it down
 *   GET  /v1/admin/areas                   states, RTOs and pincodes we cover
 *   POST /v1/admin/rtos                    add an RTO
 *   PUT  /v1/admin/rtos/:code              rename it, or say which city it is in
 *   POST /v1/admin/pincodes                cover a new pincode
 *   PUT  /v1/admin/pincodes/:pincode       fix one
 *   POST /v1/admin/imports/{cars,showrooms,pincodes}   check or save many from a file
 */
import type { FastifyInstance } from "fastify";
import { PUBLIC } from "../../../shared/security/access-control.js";
import { IMPORT_BODY_LIMIT } from "../../../shared/database/import-rows.js";
import { IMPORT_KINDS } from "../repositories/catalogue-import.repository.js";
import type { CatalogueController } from "../controllers/catalogue.controller.js";

/** A 360° view of 1.5 MB grows by a third as text. */
const PHOTO_BODY_LIMIT = 2100 * 1024;
const ADMIN = { access: { permission: "catalogue:manage", network: "admin" } } as const;
const WRITE = { ...ADMIN, rateLimit: { max: 30, timeWindow: "1 minute" } } as const;

export function catalogueRoutes(
  app: FastifyInstance,
  options: { controller: CatalogueController },
): void {
  const { controller } = options;
  app.get("/v1/coverage", { config: { access: PUBLIC } }, controller.coverage);
  app.get("/v1/states", { config: { access: PUBLIC } }, controller.listStates);
  // Asked while somebody types.
  const looking = { access: PUBLIC, rateLimit: { max: 120, timeWindow: "1 minute" } } as const;
  app.get("/v1/places", { config: looking }, controller.searchPlaces);
  app.get("/v1/places/:pincode", { config: looking }, controller.findPlace);
  app.post(
    "/v1/nearest-pincode",
    { config: { access: PUBLIC, rateLimit: { max: 20, timeWindow: "1 minute" } } },
    controller.nearestPincode,
  );
  app.get("/v1/admin/showrooms", { config: ADMIN }, controller.listShowrooms);
  app.post("/v1/admin/showrooms", { config: WRITE }, controller.createShowroom);
  app.put("/v1/admin/showrooms/:showroomId", { config: WRITE }, controller.replaceShowroom);
  const showroom = "/v1/admin/showrooms/:showroomId";
  // Not catalogue:manage: whoever types an address must not be the one who lets buyers' numbers go there.
  const checking = {
    access: { permission: "showroom-contacts:confirm", network: "admin" },
    rateLimit: { max: 10, timeWindow: "1 minute" },
  } as const;
  app.post(`${showroom}/email-check`, { config: checking }, controller.sendEmailCode);
  app.post(`${showroom}/email-check/confirm`, { config: checking }, controller.confirmEmail);
  app.post(`${showroom}/whatsapp-check`, { config: checking }, controller.confirmWhatsApp);
  app.get("/v1/admin/variants", { config: ADMIN }, controller.listCars);
  app.post("/v1/admin/variants", { config: WRITE }, controller.createVariant);
  app.put("/v1/admin/variants/:variantId", { config: WRITE }, controller.updateCar);
  app.get("/v1/variants/:variantId/photos", { config: { access: PUBLIC } }, controller.listPhotos);
  // A page of cars asks for one each, and browsers keep them.
  const pictures = { access: PUBLIC, rateLimit: { max: 400, timeWindow: "1 minute" } } as const;
  app.get("/v1/car-photos/:photoId", { config: pictures }, controller.photo);
  app.post(
    "/v1/admin/variants/:variantId/photos",
    {
      config: { ...WRITE, rateLimit: { max: 120, timeWindow: "1 minute" } },
      bodyLimit: PHOTO_BODY_LIMIT,
    },
    controller.addPhoto,
  );
  app.put("/v1/admin/car-photos/:photoId/first", { config: WRITE }, controller.putPhotoFirst);
  app.delete("/v1/admin/car-photos/:photoId", { config: WRITE }, controller.removePhoto);
  app.get("/v1/admin/areas", { config: ADMIN }, controller.listAreas);
  app.post("/v1/admin/rtos", { config: WRITE }, controller.addRto);
  app.put("/v1/admin/rtos/:code", { config: WRITE }, controller.replaceRto);
  app.post("/v1/admin/pincodes", { config: WRITE }, controller.addPincode);
  app.put("/v1/admin/pincodes/:pincode", { config: WRITE }, controller.replacePincode);
  for (const kind of IMPORT_KINDS) {
    app.post(
      `/v1/admin/imports/${kind}`,
      { config: WRITE, bodyLimit: IMPORT_BODY_LIMIT },
      controller.importFile(kind),
    );
  }
}
