# Authentication and security

How FairQuote signs people in, keeps sessions safe, and protects the API. Who may call which
endpoint (roles, permissions, admin network) and how other sites are kept out is in
[api-security.md](api-security.md). The identity
provider is [Clerk](https://clerk.com) for now; the code keeps it behind small seams so it
can be swapped (see [Changing provider](#changing-provider)).

## Who does what

| Part                            | Responsibility                                                                                                                                                                              |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Clerk**                       | Stores accounts and password hashes, sends verification and reset emails, runs Google OAuth, issues sessions, bot protection, breached-password checks, two-step verification, device list. |
| **App** (`client/`, Next.js 16) | Our own sign-up, sign-in and reset pages (Clerk Core 3 hooks), route protection in `src/proxy.ts`, account and preferences in Settings, sending the session token to the API.               |
| **API** (`backend/`, Fastify)   | Verifies the session token on protected routes (`requireUser`, `requireRole`), never sees a password.                                                                                       |
| **Website** (`fairquote-app`)   | Marketing only. "Sign in" and "Get started" link to the app's `/sign-in` and `/sign-up`.                                                                                                    |

## Architecture

```mermaid
flowchart LR
  subgraph Browser
    W[Website<br/>fairquote-app]
    A[App pages<br/>Next.js]
    F[Sign-in / sign-up forms<br/>useSignIn · useSignUp]
  end
  P[proxy.ts<br/>clerkMiddleware]
  C[(Clerk<br/>accounts · sessions)]
  G[Google OAuth]
  API[FairQuote API<br/>Fastify]
  DB[(Postgres)]

  W -- "Sign in / Get started" --> F
  F -- "password, codes, OAuth start" --> C
  C <-- "OAuth" --> G
  C -- "session cookie (__session, short-lived JWT)" --> A
  A -- "every request" --> P
  P -- "no session → /sign-in?redirect_url=…" --> F
  A -- "Authorization: Bearer &lt;session JWT&gt;" --> API
  API -- "verify signature, expiry, azp, sts" --> API
  API --> DB
```

### Sign up with email

```mermaid
sequenceDiagram
  actor B as Buyer
  participant App as /sign-up
  participant Clerk
  B->>App: name, email, password, confirm password
  App->>App: Zod checks (match, 8–72 chars, letter + number/symbol)
  App->>Clerk: signUp.password({ firstName, lastName, emailAddress, password })
  Clerk-->>App: ok, or field error (taken email, breached password, bot check)
  App->>Clerk: verifications.sendEmailCode()
  Clerk-->>B: 6-digit code by email
  B->>App: code
  App->>Clerk: verifications.verifyEmailCode({ code })
  App->>Clerk: finalize({ navigate })
  Clerk-->>App: session cookie
  App->>App: go to redirect_url (same site only) or the home page
```

### Continue with Google

```mermaid
sequenceDiagram
  actor B as Buyer
  participant App
  participant Clerk
  participant Google
  B->>App: Continue with Google
  App->>Clerk: signIn.sso({ strategy: "oauth_google", redirectCallbackUrl: /sso-callback })
  Clerk->>Google: OAuth (state, PKCE)
  Google-->>Clerk: profile + verified email
  Clerk-->>App: /sso-callback
  App->>App: HandleSSOCallback
  alt existing account
    App->>App: into the app
  else new account, details missing
    App->>App: /sign-in/continue (name)
  else extra step needed (2FA)
    App->>App: /sign-in
  end
```

### Calling the API

```mermaid
sequenceDiagram
  participant App
  participant Clerk as Clerk (in the browser)
  participant API
  App->>Clerk: getToken()
  Clerk-->>App: JWT (expires in ~60 s, refreshed in the background)
  App->>API: GET /v1/me<br/>Authorization: Bearer JWT
  API->>API: verifyToken: signature, exp/nbf, azp in CLERK_AUTHORIZED_PARTIES, sts ≠ pending
  API-->>App: { userId, role, sessionId } or 401 problem+json
```

## Code structure

```
client/src/
├── proxy.ts                      # clerkMiddleware: everything but the auth pages needs a session
├── config/clerk.ts               # auth routes and the Clerk component theme
├── app/
│   ├── layout.tsx                # ClerkProvider
│   ├── (auth)/                   # brand panel + form; noindex
│   │   ├── sign-in/              # page, reset-password/, continue/, tasks/
│   │   ├── sign-up/
│   │   └── sso-callback/
│   ├── (app)/                    # the website: open pages, and the buyer's own (proxy.ts tells them apart)
│   └── (work)/                   # staff and dealers: admin/, dealer/
├── features/
│   ├── auth/
│   │   ├── components/           # sign-up, sign-in, reset, continue, sso-callback, session-tasks
│   │   │                         #   forms + AuthCard, Field, PasswordField, GoogleButton
│   │   ├── hooks/                # use-finish-auth (where to go after sign-in), use-sign-out
│   │   └── lib/                  # Zod schemas, redirect guard, Clerk error messages
│   ├── account/                  # hooks/use-account: the Clerk user; lib/preferences
│   └── settings/                 # Profile, Sign-in and security, preferences, privacy

backend/src/
├── shared/auth/token-verifier.ts # TokenVerifier, ClerkTokenVerifier
├── shared/middleware/auth.ts    # requireUser, requireRole, principalOf
└── features/account/            # GET /v1/me (routes + controller)
```

Pages never call Clerk for account data directly: they use `useAccount()`. The API never
imports Clerk outside `shared/auth/token-verifier.ts`: routes depend on the `TokenVerifier` interface.

## Security controls

| Risk                                              | Control                                                                                                                                                                                                                                                                        | Where                                            |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------ |
| Weak or reused passwords                          | 8–72 characters with a letter and a number or symbol; Clerk rejects passwords found in known breaches                                                                                                                                                                          | `lib/validation.ts`, Clerk                       |
| Fake or mistyped emails                           | Email must be verified with a 6-digit code before the account exists                                                                                                                                                                                                           | sign-up form, Clerk                              |
| Bots creating accounts                            | Clerk bot protection (challenge in `#clerk-captcha`)                                                                                                                                                                                                                           | sign-up form, Clerk                              |
| Password guessing                                 | Clerk's per-account lockout and rate limits; the API's own per-IP limits                                                                                                                                                                                                       | Clerk, `app.ts`                                  |
| Stolen password                                   | Optional two-step (authenticator app, backup codes); "new device" email code                                                                                                                                                                                                   | sign-in form, Clerk                              |
| Stolen session                                    | Session JWT lives about 60 seconds and is refreshed in the background; sign-out and "sign out of other devices" revoke sessions; password reset signs out every other device                                                                                                   | Clerk, reset form                                |
| Half-finished sessions                            | Sessions with a pending task (set up MFA, replace a breached password) are refused by the API (`sts: pending`)                                                                                                                                                                 | `ClerkTokenVerifier`                             |
| Token from another app on the same Clerk instance | API checks `azp` against `CLERK_AUTHORIZED_PARTIES`                                                                                                                                                                                                                            | `ClerkTokenVerifier`                             |
| Open redirect after sign-in                       | `redirect_url` followed only for same-site paths, never back into the auth pages                                                                                                                                                                                               | `lib/redirect.ts`                                |
| CSRF on the API                                   | Bearer header, not cookies, so a forged cross-site request carries no credentials; CORS allow-list; writes from an Origin not on the list get 403; writes accept JSON only (forms and `text/plain` get 415, so every cross-site write needs a preflight)                       | `services/fairquote/http/request.ts`, `shared/plugins/security.ts`    |
| SQL injection                                     | Every query is parameterised ($1, $2…); an ESLint rule fails the build if SQL passed to `.query()` contains `${}` or `+`; a test sends injection payloads straight to the repository                                                                                           | `*.pg-repository.ts`, `backend/eslint.config.js` |
| XSS                                               | React escapes all output; no `dangerouslySetInnerHTML`/`eval`; Content-Security-Policy on every page (scripts, frames and connections only from us, this Clerk instance and the API; no plugins; no framing; forms post only to us); the API itself sends `default-src 'none'` | `src/config/csp.ts`, `next.config.ts`            |
| Clickjacking, sniffing, referrer leaks            | `X-Frame-Options: DENY`, `nosniff`, `strict-origin-when-cross-origin`, HSTS, Permissions-Policy                                                                                                                                                                                | `next.config.ts`                                 |
| Account enumeration                               | Turn on Clerk's enumeration protection (dashboard) so sign-in and reset don't confirm whether an email exists                                                                                                                                                                  | Clerk dashboard                                  |
| Tampered preferences                              | Preferences live in `unsafeMetadata` (browser-writable) and are validated on every read; roles live in `publicMetadata`, which only the server can set                                                                                                                         | `features/account/lib/preferences.ts`            |
| Destructive actions on an old session             | Delete account goes through Clerk's step-up check (re-enter password or code)                                                                                                                                                                                                  | privacy panel                                    |
| Secrets in logs                                   | The API redacts `authorization` and `cookie` headers                                                                                                                                                                                                                           | `app.ts`                                         |

**Not done yet:** a nonce-based CSP (strict `script-src`; needs per-request rendering), per-user
rate limits in the API, a users table synced by Clerk webhooks, and an audit log.

## Set up Clerk

1. Create an application at [dashboard.clerk.com](https://dashboard.clerk.com).
2. **User & authentication**:
   - Email: on, **verify at sign-up** with an **email verification code**.
   - Password: on. Keep **reject compromised passwords** on.
   - **Name**: on (first and last name).
   - Social connections: **Google** on. In development Clerk's shared credentials work; in
     production add your own Google OAuth client and set its redirect URI to the one Clerk shows.
   - Attack protection: **bot protection** and **enumeration protection** on.
   - Multi-factor: authenticator app and backup codes (optional for users).
3. **Sessions → Customize session token**, for admin roles in the API:
   ```json
   { "metadata": "{{user.public_metadata}}" }
   ```
4. **Paths**: sign-in URL `/sign-in`, sign-up URL `/sign-up`.
5. Keys:
   - `client/.env.local`: `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`,
     `NEXT_PUBLIC_CLERK_SIGN_IN_URL=/sign-in`, `NEXT_PUBLIC_CLERK_SIGN_UP_URL=/sign-up`.
   - `backend/.env`: `CLERK_SECRET_KEY` and `CLERK_AUTHORIZED_PARTIES` (the app's origin,
     e.g. `http://localhost:3000`). Optionally `CLERK_JWT_KEY` (the PEM public key) so tokens
     verify without a network call.
6. Make the first admin: set their **public metadata** to `{ "role": "admin" }`. They add
   everyone else on the app's Team page.

## Clerk compared with Firebase Authentication

Prices checked December 2026; both change often.

|                            | Clerk                                                                                          | Firebase Authentication                                                               |
| -------------------------- | ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Free tier                  | 50,000 **monthly retained users** (users who return at least a day after signing up)           | 50,000 **monthly active users** (email, social, anonymous)                            |
| Paid                       | Pro $25/month ($20 yearly), then $0.02 per retained user from 50,001 to 100,000                | $0.0055 per MAU from 50,000, falling with volume; needs the Identity Platform upgrade |
| Phone / SMS                | Paid add-on on Pro                                                                             | Never free; billed per SMS                                                            |
| Two-step (MFA)             | Pro: authenticator app, SMS, backup codes; passkeys                                            | Identity Platform upgrade: SMS and authenticator app; no passkeys                     |
| Enterprise SSO (SAML/OIDC) | Pro includes one connection; more cost extra                                                   | Identity Platform: first 50 MAU free, then $0.015 per MAU                             |
| Ready-made UI              | Full components (`<SignIn>`, `<UserProfile>`, device list, account linking) and headless hooks | FirebaseUI (basic); most apps build their own                                         |
| Sessions                   | Short-lived JWT (about 60 s) plus a long-lived client session; revoke per device               | ID token valid 1 hour plus a refresh token; revoking needs the Admin SDK              |
| Server verification        | `@clerk/backend` `verifyToken` (JWKS or PEM)                                                   | Firebase Admin SDK `verifyIdToken`                                                    |
| Bot and breach protection  | Built in (bot challenge, breached-password check)                                              | Not built in (add App Check, reCAPTCHA)                                               |
| Lock-in                    | Users exportable; we keep Clerk behind `TokenVerifier` and `useAccount()`                      | Same considerations; tied to Google Cloud                                             |
| Fits FairQuote when        | We want polished auth fast with security defaults on                                           | We want the cheapest scale or already run on Google Cloud                             |

## Changing provider

Moving to Firebase (or Auth0, Supabase) touches three places:

1. **API**: write a `FirebaseTokenVerifier` that implements `TokenVerifier` (`verifyIdToken`,
   map `uid` and custom claims to `Principal`). Routes don't change.
2. **App**: replace `features/auth/*` forms' calls (`signUp.password` →
   `createUserWithEmailAndPassword`, and so on), `useAccount()`, `hooks/use-sign-out.ts`, and
   `proxy.ts` (verify a session cookie with the Admin SDK).
3. **Users**: export from Clerk and import with password hashes (both support bcrypt).
