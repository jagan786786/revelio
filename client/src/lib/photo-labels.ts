import type { CarPhoto, PhotoPart, PhotoView } from "@/services/fairquote";

export const viewLabel: Record<PhotoView, string> = {
  exterior: "Exterior",
  interior: "Interior",
  "spin-exterior": "360° exterior",
  "spin-interior": "360° interior",
};
export const partLabel: Record<PhotoPart, string> = {
  front: "Front",
  corner: "Front and side",
  side: "Side",
  rear: "Rear",
  lights: "Lights",
  wheel: "Wheels",
  boot: "Boot",
  engine: "Engine",
  dashboard: "Dashboard",
  steering: "Steering wheel",
  screen: "Screen",
  controls: "Gear lever and controls",
  "front-seats": "Front seats",
  "rear-seats": "Rear seats",
  roof: "Roof",
  storage: "Storage",
  other: "Another part",
};

/** "Rear seats", or "Interior" for a photo of something that has no name here. */
export const photoTitle = ({ view, part }: Pick<CarPhoto, "view" | "part">) =>
  part === null || part === "other" ? viewLabel[view] : partLabel[part];

export const isSpin = (view: PhotoView) => view.startsWith("spin-");
