/**
 * SQL for "this showroom has confirmed its email address": staff entered the code we sent there.
 * It holds for that address only, so a changed one has to be confirmed again. `alias` is fixed
 * text from the calling query.
 */
export const emailConfirmed = (alias: string): string => `
  EXISTS (SELECT 1 FROM showroom_email_checks confirmed
           WHERE confirmed.showroom_id = ${alias}.id AND confirmed.confirmed_at IS NOT NULL
             AND lower(confirmed.email) = lower(${alias}.email))`;
