import type { CarPhoto, PhotoLicence } from "@/services/fairquote";

const creative = (kind: string, version: string) => ({
  name: `CC ${kind.toUpperCase()} ${version}`,
  url: `https://creativecommons.org/licenses/${kind}/${version}/`,
});
/** The licences as people know them, and where to read them. */
export const LICENCES: Record<PhotoLicence, { name: string; url: string | null }> = {
  cc0: { name: "CC0", url: "https://creativecommons.org/publicdomain/zero/1.0/" },
  "cc-by-2.0": creative("by", "2.0"),
  "cc-by-3.0": creative("by", "3.0"),
  "cc-by-4.0": creative("by", "4.0"),
  "cc-by-sa-2.0": creative("by-sa", "2.0"),
  "cc-by-sa-3.0": creative("by-sa", "3.0"),
  "cc-by-sa-4.0": creative("by-sa", "4.0"),
  permission: { name: "used with permission", url: null },
  own: { name: "", url: null },
};

/** "Photo: A. Person, CC BY-SA 4.0" */
export function creditOf({ author, licence }: Pick<CarPhoto, "author" | "licence">): string {
  return ["Photo: " + author, LICENCES[licence].name].filter(Boolean).join(", ");
}
