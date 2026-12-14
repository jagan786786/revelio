/**
 * Turns Clerk's error objects into one sentence for the buyer. Clerk returns errors per
 * field (`errors.fields.password`) and for the whole attempt (`errors.global`, or the `error`
 * returned by a call). Its `longMessage` is written for end users; `message` is the fallback.
 */
type FieldErrorLike = { message: string; longMessage?: string | undefined } | null | undefined;

export function fieldMessage(error: FieldErrorLike): string | null {
  if (!error) return null;
  return error.longMessage ?? error.message;
}

type ClerkErrorLike = {
  message?: string;
  longMessage?: string;
  errors?: { message?: string; longMessage?: string; code?: string }[];
} | null;

/** The message for a failed call, or null when it succeeded. */
export function callMessage(error: ClerkErrorLike | undefined): string | null {
  if (!error) return null;
  const first = error.errors?.[0];
  return first?.longMessage ?? first?.message ?? error.longMessage ?? error.message ?? GENERIC;
}

export function globalMessage(
  errors: { global: ClerkErrorLike[] | null } | undefined,
): string | null {
  const first = errors?.global?.[0];
  return first ? callMessage(first) : null;
}

export const GENERIC = "Something went wrong. Please try again.";
