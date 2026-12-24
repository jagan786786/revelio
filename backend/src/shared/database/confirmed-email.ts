/**
 * SQL for "this showroom has confirmed its email address": an admin entered the code we sent there,
 * and the address hasn't been changed since, not even away and back (email_version counts every
 * change). `alias` is fixed text from the calling query.
 */
export const emailConfirmed = (alias: string): string => `
  EXISTS (SELECT 1 FROM showroom_email_checks confirmed
           WHERE confirmed.showroom_id = ${alias}.id AND confirmed.confirmed_at IS NOT NULL
             AND confirmed.email_version = ${alias}.email_version)`;
