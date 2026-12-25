import type { QuotePick } from "@/services/fairquote";

const PICK = /^([0-9a-f-]{36}):([1-9]\d{0,4})$/;

/** ?quotes=<id>:<version>,… Anything malformed is left out. */
export function parsePicks(text: string | null): QuotePick[] {
  return (text ?? "").split(",").flatMap((part) => {
    const match = PICK.exec(part);
    return match ? [{ quoteId: match[1]!, version: Number(match[2]) }] : [];
  });
}
