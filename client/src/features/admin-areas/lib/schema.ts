import { z } from "zod";

const between = (min: number, max: number) => (value: string) => {
  const number = Number(value);
  return value.trim() !== "" && number >= min && number <= max;
};

export const pincodeSchema = z.object({
  pincode: z.string().regex(/^[1-9]\d{5}$/, "A 6-digit pincode"),
  rtoCode: z.string().min(1, "Choose the RTO"),
  locality: z.string().trim().min(2, "The locality, e.g. Kondapur").max(80),
  latitude: z.string().refine(between(6, 38), "Between 6 and 38 (India)"),
  longitude: z.string().refine(between(68, 98), "Between 68 and 98 (India)"),
});
export type PincodeValues = z.infer<typeof pincodeSchema>;

export const blankPincode: PincodeValues = {
  pincode: "",
  rtoCode: "",
  locality: "",
  latitude: "",
  longitude: "",
};

export const rtoSchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{2}-\d{2,3}$/, "Like TG-10"),
  name: z.string().trim().min(2, "The office’s name").max(120),
  district: z.string().trim().min(2, "The district").max(80),
  /** Left empty: price trends use the district. */
  city: z.union([z.literal(""), z.string().trim().min(2, "The city").max(80)]),
});
export type RtoValues = z.infer<typeof rtoSchema>;

export const blankRto: RtoValues = { code: "", name: "", district: "", city: "" };
