/**
 * SQL for "an admin has confirmed that this is the showroom's email address (or WhatsApp number)",
 * and it hasn't been changed since, not even away and back (the version counts every change).
 * Email: the showroom read out a code we sent there. WhatsApp: the admin stated how they checked
 * it; the codes of migration 0019 don't count. `alias` is fixed text from the calling query.
 */
export type ConfirmedChannel = "email" | "whatsapp";

const PROOF = { email: "", whatsapp: "AND confirmed.confirmed_how IS NOT NULL" } as const;

export const contactConfirmed = (channel: ConfirmedChannel, alias: string): string => `
  EXISTS (SELECT 1 FROM showroom_${channel}_checks confirmed
           WHERE confirmed.showroom_id = ${alias}.id AND confirmed.confirmed_at IS NOT NULL
             AND confirmed.${channel}_version = ${alias}.${channel}_version ${PROOF[channel]})`;
