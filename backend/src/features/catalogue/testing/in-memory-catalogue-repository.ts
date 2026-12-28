/**
 * In-memory CatalogueRepository for tests: the same rules as Postgres (unique ids,
 * known pincodes, coordinates from the pincode).
 */
import type {
  AdminCar,
  AdminShowroom,
  CarChanges,
  NewVariant,
  ShowroomRecord,
} from "../models/catalogue.model.js";
import type {
  CatalogueRepository,
  ShowroomWriteResult,
} from "../repositories/catalogue.repository.js";

export class InMemoryCatalogueRepository implements CatalogueRepository {
  private readonly showrooms = new Map<string, AdminShowroom>();
  private readonly variants = new Map<string, NewVariant>();

  constructor(
    private readonly pincodes: Record<string, { latitude: number; longitude: number } | null> = {
      "500084": { latitude: 17.46, longitude: 78.36 },
    },
    showrooms: AdminShowroom[] = [],
  ) {
    for (const showroom of showrooms) this.showrooms.set(showroom.id, showroom);
  }

  listShowrooms(): Promise<AdminShowroom[]> {
    return Promise.resolve(
      [...this.showrooms.values()].sort(
        (a, b) => a.brand.localeCompare(b.brand) || a.name.localeCompare(b.name),
      ),
    );
  }

  createShowroom(showroom: ShowroomRecord): Promise<ShowroomWriteResult> {
    return Promise.resolve(this.write(showroom, this.showrooms.has(showroom.id) ? "exists" : null));
  }

  replaceShowroom(showroom: ShowroomRecord, version: number | null): Promise<ShowroomWriteResult> {
    const current = this.showrooms.get(showroom.id);
    const refusal = !current
      ? "not_found"
      : version !== null && version !== current.version
        ? "changed"
        : null;
    return Promise.resolve(this.write(showroom, refusal));
  }

  listCars(): Promise<AdminCar[]> {
    return Promise.resolve(
      [...this.variants.values()].map((car) => ({
        ...car,
        details: car.details ?? null,
        photo: null,
        isActive: true,
        pricedIn: [],
      })),
    );
  }

  updateCar(car: CarChanges): Promise<"updated" | "not_found"> {
    const current = this.variants.get(car.id);
    if (!current) return Promise.resolve("not_found");
    this.variants.set(car.id, { ...current, ...car });
    return Promise.resolve("updated");
  }

  createVariant(variant: NewVariant): Promise<boolean> {
    const duplicate = [...this.variants.values()].some(
      (v) =>
        v.id === variant.id ||
        (v.brand === variant.brand &&
          v.model === variant.model &&
          v.name === variant.name &&
          v.fuel === variant.fuel &&
          v.transmission === variant.transmission),
    );
    if (!duplicate) this.variants.set(variant.id, variant);
    return Promise.resolve(!duplicate);
  }

  private write(
    showroom: ShowroomRecord,
    refusal: "exists" | "not_found" | "changed" | null,
  ): ShowroomWriteResult {
    if (!(showroom.pincode in this.pincodes)) return { ok: false, reason: "unknown_pincode" };
    const pin = this.pincodes[showroom.pincode] ?? null;
    const latitude = showroom.latitude ?? pin?.latitude ?? null;
    const longitude = showroom.longitude ?? pin?.longitude ?? null;
    if (latitude === null || longitude === null) return { ok: false, reason: "location_required" };
    if (refusal) return { ok: false, reason: refusal };
    const version = (this.showrooms.get(showroom.id)?.version ?? 0) + 1;
    const stored = {
      ...showroom,
      latitude,
      longitude,
      version,
      emailConfirmed: false,
      whatsappConfirmed: false,
    };
    this.showrooms.set(showroom.id, stored);
    return { ok: true, showroom: stored };
  }
}
