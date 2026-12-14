/**
 * Clerk's own components (the Security tab's account manager) styled with the app's
 * tokens, so they look like part of FairQuote rather than an embedded widget.
 */
export const clerkAppearance = {
  variables: {
    colorPrimary: "#1F4FD1",
    colorDanger: "#C42634",
    colorForeground: "#10223D",
    colorMutedForeground: "#5A6578",
    colorBackground: "#FFFFFF",
    colorInputBackground: "#FFFFFF",
    colorBorder: "#D9DFE8",
    borderRadius: "0.625rem",
    fontFamily: '"Archivo", ui-sans-serif, system-ui, sans-serif',
  },
};

/** Where Clerk's auth pages live (also set as NEXT_PUBLIC_CLERK_SIGN_IN_URL / _SIGN_UP_URL). */
export const authRoutes = {
  signIn: "/sign-in",
  signUp: "/sign-up",
  resetPassword: "/sign-in/reset-password",
  continueSignUp: "/sign-in/continue",
  tasks: "/sign-in/tasks",
  ssoCallback: "/sso-callback",
  afterAuth: "/",
} as const;
