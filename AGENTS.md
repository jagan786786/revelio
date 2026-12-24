## FairQuote

- Monorepo layout: the Next.js frontend lives in `client/`, the API in `backend/` (see its
  section below). Each is a separate npm package with its own `package.json`, lockfile and
  ESLint config. Shared repo-wide files stay at the root (`README.md`, `AGENTS.md`, `docs/`,
  `scripts/`, `.nvmrc`, `.github/`). Paths in this section are relative to `client/`, and all
  of its npm commands run from inside `client/`.
- This is the app, not the marketing site: no hero or landing sections here. Product marketing lives in the separate fairquote-app repo; link to it with `siteConfig.websiteUrl`.
- Next.js App Router. `src/app/<route>/page.tsx` stays thin and renders a page from `src/features/<feature>/`.
- Structure is described in `docs/architecture.md`; keep it true when you move things.
- Frontend patterns and the checklist for new client code are in `docs/frontend-guide.md`: features used only through their `index.ts` (ESLint-enforced), server data via TanStack Query (`services/fairquote/<domain>/<domain>.queries.ts`, never a `useEffect` fetch), shareable state in the URL (nuqs), and a hook + props-only view for screens. The compare screen is the reference.
- Every feature folder is `src/features/<feature>/` with `<feature>-page.tsx`, `components/`, `hooks/` and `lib/` (pure logic and Zod schemas). A feature has only the folders it uses.
- The data layer lives in `src/services/fairquote/<domain>/` with `*.types.ts`, `*.api.ts`, `*.mapper.ts`, `*.service.ts` (live or demo), `*.queries.ts` and `index.ts` as needed. Shared transport lives in `http/`, keys in `query-keys.ts`, offline data in `demo/` and `NEXT_PUBLIC_FAIRQUOTE_API_URL` in `config.ts`. Import only through `@/services/fairquote`.
- Tests live in `client/test/`, which mirrors `src/`: the test for `src/lib/format.ts` is `test/lib/format.test.ts`, and for `src/features/compare/compare-page.tsx` it is `test/features/compare/compare-page.test.tsx`. Import the subject through `@/…`, not a relative path. Shared setup is `test/setup.ts`; fixtures stay inside `src/` in a `testing/` folder next to what they stand in for.
- Reusable UI goes in `src/components/shared`; shadcn primitives in `src/components/ui`; feature-only components in `src/features/<feature>/components`.
- Auth is Clerk (Core 3). Every page outside `(auth)` is protected by `src/proxy.ts`. Read the signed-in buyer through `useAccount()` (`features/account/hooks`), never Clerk's `useUser` in pages; auth forms live in `features/auth`. See `docs/auth.md`.
- Format money with `@/lib/format`; link with `routes` from `@/config/navigation`.
- Run `npm run check` (typecheck, lint, tests) and `npm run build` before committing.
- npm is the primary package manager: `client/package-lock.json` is this package's only committed lockfile (`backend/` has its own). Bun also works (`bun install` reads the npm lockfile); do not commit `bun.lock`.
- Commit as `Jagannath Patro <jagannathpatro234@gmail.com>`.

## FairQuote API (`backend/`)

- A separate Node package (Fastify, TypeScript, Postgres) with its own `package.json`, lockfile, ESLint config and tests. Run commands from `backend/`.
- Each feature is a folder in `src/features/<feature>/` with one folder per layer: `routes/` (URL, guard, limit → controller), `controllers/` (parse with `dto/*.request.ts`, call one service method, reply with `ok`/`created` from `shared/http/reply.ts` and `dto/*.response.ts`), `services/` (use cases), `engine/` (pure calculations), `repositories/` (interface + `*.pg-repository.ts` with the SQL), `models/` (types), `errors/`. Its `index.ts` exports a `defineFeature(...)` and is the only file other code imports. A feature has only the folders it uses. No business logic in controllers, no SQL in services, no Fastify in services. Throw `httpErrors.*` (`shared/errors/http-errors.ts`) or a feature error; never write an error reply by hand.
- `src/features/` may import `src/shared/` (auth, middleware, errors, validation, plugins, http, database, utils), never the other way round and never another feature. Only `container.ts` (builds repositories and services) and `routes.ts` (the `features` list, and every endpoint in its header) know which features exist. Add every new endpoint to that list.
- Tests live in `backend/test/`, which mirrors `src/`: the test for `src/features/fair-price/engine/pricing-engine.ts` is `test/features/fair-price/engine/pricing-engine.test.ts`. Cross-feature HTTP policies go in `test/http/`. Fixtures, fakes and helpers stay **inside `src/`**, next to the code they stand in for: a feature's own in `src/features/<feature>/testing/`, generic ones in `src/shared/testing/`, app wiring in `src/testing/`. Anything under a `testing/` folder is excluded from the build.
- Every route declares `config: { access: PUBLIC }` or `config: { access: { permission: "…", network?: "admin" } }` (`src/shared/security/access-control.ts`); a route without one fails at startup. Ask for a permission, never a role; roles map to permissions in `src/shared/auth/permissions.ts`. Read the caller with `principalOf(request)`. Add every endpoint to the access matrix in `docs/api-security.md`. Clerk is only used in `src/shared/auth/token-verifier.ts`.
- The Postgres pool (`shared/database/database.ts`) and Clerk (`shared/auth/clerk.ts`) are singletons, created only in `container.ts`. Pass `database.pool` and `clerk.verifier` into constructors; never call `Database.instance()` or `Clerk.instance()` inside services or repositories.
- Before writing backend code, read the checklist at the end of `docs/design-review.md` (design, concurrency, resources, failure). Related writes go in `withTransaction()` (`shared/database/transaction.ts`); a read-then-write needs a row lock or a constraint, and a test that runs it concurrently from two pools against real Postgres. Anything that must follow a change (a notification) is stored with it through `addToOutbox()` (`shared/outbox`), never sent only after the commit. Data shared between requests (caches, module variables) must be immutable. Remember every replica has its own pool, cache and rate-limit counters.
- Money is integer paise (`Paise`) and rates are basis points (`BasisPoints`) from `src/shared/utils/money.ts`; JSON fields carrying money end in `Paise`.
- Migrations in `backend/migrations/` are append-only: never edit an applied file, add a new one. Tax rules are data with a `source_reference`.
- Run `npm run check` and, with `TEST_DATABASE_URL` set, `npm run test:integration` before committing.
