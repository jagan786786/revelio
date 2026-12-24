/**
 * SQL for "this showroom has confirmed its email address (or WhatsApp number)": an admin entered
 * the code we sent there, and it hasn't been changed since, not even away and back (the version
 * counts every change). `alias` is fixed text from the calling query.
 */
export type ConfirmedChannel = "email" | "whatsapp";

export const contactConfirmed = (channel: ConfirmedChannel, alias: string): string => `
  EXISTS (SELECT 1 FROM showroom_${channel}_checks confirmed
           WHERE confirmed.showroom_id = ${alias}.id AND confirmed.confirmed_at IS NOT NULL
             AND confirmed.${channel}_version = ${alias}.${channel}_version)`;
