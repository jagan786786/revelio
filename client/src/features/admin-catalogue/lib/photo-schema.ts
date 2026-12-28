import { z } from "zod";

import { LICENCES } from "@/lib/photo-credit";
import { PHOTO_LICENCES, type CarPhoto } from "@/services/fairquote";

const OURS: Partial<Record<CarPhoto["licence"], string>> = {
  permission: "We have written permission",
  own: "We took it ourselves",
};
export const licenceOptions = PHOTO_LICENCES.map((licence) => ({
  value: licence,
  label: OURS[licence] ?? LICENCES[licence].name,
}));
/** Free ones are found on a page, where anybody can check them. */
export const needsPage = (licence: CarPhoto["licence"]) =>
  licence !== "permission" && licence !== "own";

export const photoSchema = z
  .object({
    licence: z.enum(PHOTO_LICENCES, { error: "Why may we show it?" }),
    author: z.string().trim().min(2, "Who took it? Their name is shown with the photo").max(120),
    sourceUrl: z
      .string()
      .trim()
      .max(500)
      .refine((v) => v === "" || (URL.canParse(v) && v.startsWith("https://")), {
        error: "Starts with https://",
      }),
    permission: z.string().trim().max(300),
    rightCar: z.boolean().refine(Boolean, "Look first: is it the car sold in India today?"),
  })
  .refine(({ licence, sourceUrl }) => !needsPage(licence) || sourceUrl !== "", {
    path: ["sourceUrl"],
    error: "The page the photo and its licence are on",
  })
  .refine(({ licence, permission }) => licence !== "permission" || permission !== "", {
    path: ["permission"],
    error: "Who allowed it, and when",
  });
export type PhotoValues = z.infer<typeof photoSchema>;
