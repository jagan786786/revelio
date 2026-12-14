## FairQuote

- Monorepo layout: the Next.js frontend lives in `client/`, the API in `backend/` (see its
  section below). Each is a separate npm package with its own `package.json`, lockfile and
  ESLint config. Shared repo-wide files stay at the root (`README.md`, `AGENTS.md`, `docs/`,
  `scripts/`, `.nvmrc`, `.github/`). Paths in this section are relative to `client/`, and all
  of its npm commands run from inside `client/`.
- This is the app, not the marketing site: no hero or landing sections here. Product marketing lives in the separate fairquote-app repo; link to it with `siteConfig.websiteUrl`.
- Next.js App Router. `src/app/<route>/page.tsx` stays thin and renders a page from `src/features/<feature>/`.
- Keep all mock price, charge, vehicle, showroom and source data in `src/services/fairquote/mock-data.ts`; pricing rules in `pricing.ts`; async access in `api.ts`. Import through `@/services/fairquote` so replacing the demo with live data stays localized. Live API calls go in `live-api.ts`, switched on by `NEXT_PUBLIC_FAIRQUOTE_API_URL` (`config.ts`).
- Reusable UI goes in `src/components/shared`; shadcn primitives in `src/components/ui`; feature-only components in `src/features/<feature>/components`.
- Auth is Clerk (Core 3). Every page outside `(auth)` is protected by `src/proxy.ts`. Read the signed-in buyer through `useAccount()` (`features/account`), never Clerk's `useUser` in pages; auth forms live in `features/auth`. See `docs/auth.md`.
- Format money with `@/lib/format`; link with `routes` from `@/config/navigation`.
- Run `npm run check` (typecheck, lint, tests) and `npm run build` before committing.
- npm is the primary package manager: `client/package-lock.json` is this package's only committed lockfile (`backend/` has its own). Bun also works (`bun install` reads the npm lockfile); do not commit `bun.lock`.
- Commit as `Jagannath Patro <jagannathpatro234@gmail.com>`.

## FairQuote API (`backend/`)

- A separate Node package (Fastify, TypeScript, Postgres) with its own `package.json`, lockfile, ESLint config and tests. Run commands from `backend/`.
- Protect routes with `requireUser(verifier)` or `requireRole(verifier, role)` from `src/http/auth.ts`; never read Clerk outside that file.
- Each feature is a module in `src/modules/<feature>/`: `domain.ts`, pure `engine.ts`, `service.ts`, a `repository.ts` interface with `postgres-repository.ts`, and `routes.ts`. Keep business logic out of routes and SQL out of services.
- Money is integer paise (`Paise`) and rates are basis points (`BasisPoints`) from `src/lib/money.ts`; JSON fields carrying money end in `Paise`.
- Migrations in `backend/migrations/` are append-only: never edit an applied file, add a new one. Tax rules are data with a `source_reference`.
- Run `npm run check` and, with `TEST_DATABASE_URL` set, `npm run test:integration` before committing.
