/**
 * What Brevo reports about an email after taking it: here, that it never arrived. Brevo doesn't
 * sign its reports; it sends the token we gave it when the webhook was made (shared/security/bearer).
 */
import { z } from "zod";
import { toBrevoTag } from "./brevo-email-sender.js";

/**
 * It didn't arrive and won't. A soft bounce is final too: Brevo sends "deferred" while it is still
 * trying, for up to 36 hours.
 */
const NOT_DELIVERED = ["hard_bounce", "soft_bounce", "blocked", "invalid_email", "error"];

const report = z.object({ event: z.string(), tags: z.array(z.string()).optional() });

/** The value of tag `name` on an email that will never arrive; null for every other report. */
export function undeliveredTag(body: unknown, name: string): string | null {
  const parsed = report.safeParse(body);
  if (!parsed.success || !NOT_DELIVERED.includes(parsed.data.event)) return null;
  const start = toBrevoTag(name, "");
  const tag = parsed.data.tags?.find((one) => one.startsWith(start));
  return tag?.slice(start.length) ?? null;
}
