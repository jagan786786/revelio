import { liveApi } from "../session";
import type { AdminShowroom, CarVariant, NewCar, ShowroomInput } from "./catalogue.types";

let liveVariants: Promise<CarVariant[]> | null = null;

/** After an admin adds a car: the next listVariants() asks the API again. */
export function forgetCachedVariants(): void {
  liveVariants = null;
}

/** The cars we price. */
export async function listVariants(): Promise<CarVariant[]> {
  // One request per page load: the catalogue rarely changes. A failure is not remembered.
  liveVariants ??= liveApi.listVariants().catch((error: unknown) => {
    liveVariants = null;
    throw error;
  });
  return liveVariants;
}

/** Admin: every showroom (active or not). */
export async function listAdminShowrooms(): Promise<AdminShowroom[]> {
  return liveApi.listAdminShowrooms();
}

export async function createShowroom(showroom: ShowroomInput): Promise<AdminShowroom> {
  return liveApi.createShowroom(showroom);
}

export async function updateShowroom(
  id: string,
  showroom: Omit<ShowroomInput, "id">,
  version: number,
): Promise<AdminShowroom> {
  return liveApi.updateShowroom(id, showroom, version);
}

export async function sendShowroomEmailCode(id: string): Promise<void> {
  return liveApi.sendShowroomEmailCode(id);
}

export async function confirmShowroomEmail(id: string, code: string): Promise<void> {
  return liveApi.confirmShowroomEmail(id, code);
}

export async function confirmShowroomWhatsApp(
  id: string,
  whatsapp: string,
  how: string,
): Promise<void> {
  return liveApi.confirmShowroomWhatsApp(id, whatsapp, how);
}

export async function createCar(car: NewCar): Promise<NewCar & { id: string }> {
  return liveApi.createCar(car);
}
