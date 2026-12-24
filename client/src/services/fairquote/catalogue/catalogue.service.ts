import { cars } from "../demo/demo-data";
import { needsApi } from "../http/request";
import { liveApi } from "../session";
import type {
  AdminShowroom,
  CheckedChannel,
  CarVariant,
  NewCar,
  ShowroomInput,
} from "./catalogue.types";

let liveVariants: Promise<CarVariant[]> | null = null;

/** After an admin adds a car: the next listVariants() asks the API again. */
export function forgetCachedVariants(): void {
  liveVariants = null;
}

/** The cars the calculator offers: the API's catalogue when live, the demo cars otherwise. */
export async function listVariants(): Promise<CarVariant[]> {
  if (!liveApi) return cars;
  // One request per page load: the catalogue rarely changes. A failure is not remembered.
  liveVariants ??= liveApi.listVariants().catch((error: unknown) => {
    liveVariants = null;
    throw error;
  });
  return liveVariants;
}

/** Admin: every showroom (active or not). */
export async function listAdminShowrooms(): Promise<AdminShowroom[]> {
  if (!liveApi) throw needsApi("manage showrooms");
  return liveApi.listAdminShowrooms();
}

export async function createShowroom(showroom: ShowroomInput): Promise<AdminShowroom> {
  if (!liveApi) throw needsApi("add showrooms");
  return liveApi.createShowroom(showroom);
}

export async function updateShowroom(
  id: string,
  showroom: Omit<ShowroomInput, "id">,
  version: number,
): Promise<AdminShowroom> {
  if (!liveApi) throw needsApi("edit showrooms");
  return liveApi.updateShowroom(id, showroom, version);
}

export async function sendShowroomEmailCode(id: string): Promise<void> {
  if (!liveApi) throw needsApi("check showrooms' email addresses");
  return liveApi.sendShowroomEmailCode(id);
}

export async function writeShowroomWhatsAppCode(id: string): Promise<{ link: string }> {
  if (!liveApi) throw needsApi("check showrooms' WhatsApp numbers");
  return liveApi.writeShowroomWhatsAppCode(id);
}

export async function confirmShowroomContact(
  id: string,
  channel: CheckedChannel,
  code: string,
): Promise<void> {
  if (!liveApi) throw needsApi("check showrooms' email addresses");
  return liveApi.confirmShowroomContact(id, channel, code);
}

export async function createCar(car: NewCar): Promise<NewCar & { id: string }> {
  if (!liveApi) throw needsApi("add cars");
  return liveApi.createCar(car);
}
