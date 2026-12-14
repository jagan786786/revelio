import { z } from "zod";

/**
 * What the forms check before anything is sent to Clerk. Clerk checks again on its side
 * (and also rejects passwords found in known data breaches), so these rules are for fast,
 * friendly feedback, not the security boundary.
 */
export const PASSWORD_MIN = 8;
/** Clerk's limit: longer passwords are truncated by bcrypt, so it refuses them. */
export const PASSWORD_MAX = 72;

const email = z
  .string()
  .trim()
  .min(1, "Enter your email address.")
  .pipe(z.email("Enter an email like name@example.com."));

export const passwordRules = [
  {
    id: "length",
    label: `At least ${String(PASSWORD_MIN)} characters`,
    test: (value: string) => value.length >= PASSWORD_MIN,
  },
  { id: "letter", label: "A letter", test: (value: string) => /\p{L}/u.test(value) },
  { id: "number", label: "A number or symbol", test: (value: string) => /[^\p{L}\s]/u.test(value) },
] as const;

const password = z
  .string()
  .min(PASSWORD_MIN, `Use at least ${String(PASSWORD_MIN)} characters.`)
  .max(PASSWORD_MAX, `Use ${String(PASSWORD_MAX)} characters or fewer.`)
  .refine((value) => passwordRules.every((rule) => rule.id === "length" || rule.test(value)), {
    message: "Use a letter and a number or symbol.",
  });

export const fullNameSchema = z
  .string()
  .trim()
  .min(2, "Enter your name.")
  .max(80, "Use 80 characters or fewer.")
  .regex(/^[\p{L}\p{M}' .-]+$/u, "Use letters, spaces, apostrophes and hyphens.");

export const signUpSchema = z
  .object({
    fullName: fullNameSchema,
    email,
    password,
    confirmPassword: z.string().min(1, "Type your password again."),
  })
  .refine((values) => values.password === values.confirmPassword, {
    path: ["confirmPassword"],
    message: "The passwords don’t match.",
  });

export type SignUpValues = z.infer<typeof signUpSchema>;

export const signInSchema = z.object({
  email,
  password: z.string().min(1, "Enter your password."),
});

export type SignInValues = z.infer<typeof signInSchema>;

export const codeSchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "Enter the 6-digit code."),
});

export const newPasswordSchema = z
  .object({
    password,
    confirmPassword: z.string().min(1, "Type your password again."),
  })
  .refine((values) => values.password === values.confirmPassword, {
    path: ["confirmPassword"],
    message: "The passwords don’t match.",
  });

/** "Sai Krishna Kompelly" → first "Sai", last "Krishna Kompelly". One word has no last name. */
export function splitFullName(fullName: string): { firstName: string; lastName?: string } {
  const [firstName = "", ...rest] = fullName.trim().split(/\s+/);
  const lastName = rest.join(" ");
  return lastName ? { firstName, lastName } : { firstName };
}
