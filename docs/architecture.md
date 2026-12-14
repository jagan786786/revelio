# Code structure

How the code is laid out, what each layer does, and how to follow a request from the
browser to the database and back. For sign-in and security, see [auth.md](auth.md).

```
revelio/
├── client/    Next.js app (what buyers use)
├── backend/   Fastify API + Postgres (prices, rules, accounts)
└── docs/      this file, auth.md, screenshots
```

Both packages are organised **by feature first, then by layer**. The URL `/v1/fair-price` lives in
`backend/src/features/fair-price/`; the screen `/calculator` lives in
`client/src/features/calculator/`. Inside a feature, the file name says the layer.

---

## Backend

### Layers

```mermaid
flowchart LR
  req([HTTP request]) --> plugins
  subgraph app["app.ts"]
    plugins["shared/plugins<br/>request id · headers · CORS · rate limit"]
  end
  plugins --> registry["routes.ts<br/>every endpoint"]
  registry --> routes["*.routes.ts<br/>URL · guard · limit"]
  routes --> guard["shared/middleware/auth.ts<br/>requireUser / requireRole"]
  guard --> controller["*.controller.ts<br/>parse · call · headers · map"]
  controller --> schemas["*.schemas.ts<br/>Zod"]
  controller --> service["*.service.ts<br/>use cases"]
  controller --> mapper["*.mapper.ts<br/>model → JSON"]
  service --> engine["engine/*.ts<br/>pure rules"]
  service --> repo{{"*.repository.ts<br/>interface"}}
  pg["*.pg-repository.ts<br/>SQL"] -. implements .-> repo
  pg --> db[(Postgres)]
  service -. throws .-> errors["*.errors.ts"]
  errors -. become .-> handler["shared/plugins/error-handler.ts<br/>problem+json"]
```

| Layer          | File                         | Does                                                                                             | Must not                    |
| -------------- | ---------------------------- | ------------------------------------------------------------------------------------------------ | --------------------------- |
| **Routes**     | `<feature>.routes.ts`        | Maps a method + URL to a controller method, with its guard and rate limit                        | Contain logic               |
| **Controller** | `<feature>.controller.ts`    | Parses the request with a schema, calls **one** service method, sets cache headers, maps to JSON | Hold business rules or SQL  |
| **Schemas**    | `<feature>.schemas.ts`       | Zod shapes for queries and bodies (what a valid request is)                                      | Know about HTTP replies     |
| **Mapper**     | `<feature>.mapper.ts`        | Domain model → response JSON (field names, paise)                                                | Fetch anything              |
| **Service**    | `<feature>.service.ts`       | The use case: load data, run rules, raise domain errors                                          | Import Fastify or write SQL |
| **Engine**     | `engine/*.ts`                | Pure calculations: same input, same output                                                       | Do I/O or read the clock    |
| **Repository** | `<feature>.repository.ts`    | Interface: what the service needs from storage                                                   | Know which database         |
|                | `<feature>.pg-repository.ts` | Postgres version of it: parameterised SQL, rows → models                                         | Contain business rules      |
| **Model**      | `<feature>.model.ts`         | Domain types and constants                                                                       | Do anything                 |
| **Errors**     | `<feature>.errors.ts`        | Errors with a stable `code` and the HTTP `status` they answer with                               |                             |

Rule of direction: routes → controller → service → repository/engine → model. Nothing points
back up. `features/` may import `shared/`; `shared/` never imports a feature; features never
import each other.

### Folder

```
backend/src/
├── server.ts            process: config → pool → container → app → listen → shutdown
├── container.ts         builds repositories and services (Postgres, Clerk). Tests skip it
├── app.ts               Fastify settings → plugins → routes
├── routes.ts            THE route table: every endpoint, and which feature owns it
├── config/env.ts        environment → typed, validated Config
│
├── features/
│   ├── health/          GET /healthz, /readyz           routes + controller
│   ├── account/         GET /v1/me                      routes + controller
│   └── fair-price/      variants, fair price, admin prices
│       ├── fair-price.routes.ts
│       ├── fair-price.controller.ts
│       ├── fair-price.schemas.ts
│       ├── fair-price.mapper.ts
│       ├── fair-price.service.ts        (+ .test.ts)
│       ├── fair-price.repository.ts
│       ├── fair-price.pg-repository.ts  (+ .integration.test.ts)
│       ├── fair-price.model.ts
│       ├── fair-price.errors.ts
│       ├── engine/pricing-engine.ts     (+ .test.ts)
│       └── testing/                     fixtures, in-memory repository (never shipped)
│
└── shared/
    ├── auth/token-verifier.ts   TokenVerifier interface + Clerk implementation
    ├── middleware/auth.ts       requireUser, requireRole, principalOf
    ├── errors/problem.ts        DomainError, ProblemError, problem+json
    ├── validation/parse.ts      parseOrThrow (400 with every bad field)
    ├── plugins/                 security.ts (headers, CORS, rate limit), error-handler.ts
    ├── http/cache.ts            Cache-Control values
    ├── database/                pool, migrator, CLI
    ├── utils/                   money (paise, basis points), time (IST dates, Clock)
    └── testing/database.ts      throwaway Postgres for integration tests
```

### Following a request: `GET /v1/fair-price?variantId=thar-lx-4wd-at&pincode=500084`

| Step | File                                       | What happens                                            | A bug here looks like                                                |
| ---- | ------------------------------------------ | ------------------------------------------------------- | -------------------------------------------------------------------- |
| 1    | `shared/plugins/security.ts`               | Request id assigned, CORS checked, rate limit counted   | 429, CORS error in the browser                                       |
| 2    | `routes.ts` → `fair-price.routes.ts`       | URL matched to `controller.getFairPrice`                | 404 `route_not_found`                                                |
| 3    | `fair-price.controller.ts` + `.schemas.ts` | Query parsed: pincode is 6 digits, variant id is a slug | 400 `invalid_request` with `errors[]`                                |
| 4    | `fair-price.service.ts`                    | Loads variant + location, then price, rules, insurance  | 404 `variant_not_found`, `pincode_not_served`, `price_not_available` |
| 5    | `fair-price.pg-repository.ts`              | The SQL                                                 | 500, or wrong data                                                   |
| 6    | `engine/pricing-engine.ts`                 | Picks one rule per charge, adds it up                   | wrong amount, 422 `rule_not_available`, 500 `rule_conflict`          |
| 7    | `fair-price.mapper.ts`                     | Model → JSON in paise                                   | wrong field name or unit                                             |
| 8    | `shared/plugins/error-handler.ts`          | Any throw becomes problem+json with `requestId`         | —                                                                    |

**Debugging tips**

- Every response has an `X-Request-Id` header, and every error body has a `requestId`. Search the
  logs for it.
- `npm run dev` prints the full route table at start-up.
- The error `code` tells you the layer: `invalid_request` = schema; `*_not_found` and
  `*_not_available` = service/data; `unauthenticated`/`forbidden` = middleware;
  `internal_error` = a bug (the log has the stack).
- To test a layer alone: engine → `pricing-engine.test.ts`; service → `fair-price.service.test.ts`
  with the in-memory repository; HTTP → `app.test.ts` (the real app, in memory); SQL →
  `npm run test:integration`.

### Adding an endpoint

Example: `GET /v1/variants/:id`.

1. **Schema**: add `variantParams` to `fair-price.schemas.ts`.
2. **Service**: add `getVariant(id)` to `fair-price.service.ts`; throw `VariantNotFoundError`
   when the repository returns `null`.
3. **Repository**: use (or add) `findActiveVariant` in the interface and the Postgres version.
4. **Controller**: add `getVariant`: parse params → call service → `toVariantJson`.
5. **Route**: `app.get("/v1/variants/:id", controller.getVariant)` in `fair-price.routes.ts`, and
   add the line to the table at the top of `routes.ts`.
6. **Tests**: service test with the in-memory repository, and one request in `app.test.ts`.

### Adding a feature

Create `features/<name>/` with the files it needs (a read-only feature may have just routes,
controller and service). Build its service in `container.ts`, its controller in `routes.ts`, and
add its routes there. Nothing else changes.

---

## Client

### Layers

```mermaid
flowchart LR
  url([URL]) --> proxy["proxy.ts<br/>signed in?"]
  proxy --> page["app/(app)/&lt;route&gt;/page.tsx<br/>routing + metadata only"]
  page --> fpage["features/&lt;f&gt;/&lt;f&gt;-page.tsx<br/>the screen"]
  fpage --> comps["features/&lt;f&gt;/components"]
  fpage --> hooks["features/&lt;f&gt;/hooks"]
  hooks --> lib["features/&lt;f&gt;/lib<br/>pure logic, schemas"]
  fpage --> svc["services/fairquote<br/>fairquote.service.ts"]
  svc --> client["api-client.ts"] --> api[(FairQuote API)]
  svc --> demo["demo/<br/>demo data + pricing"]
  fpage --> stores["providers/<br/>workspace store, quote check"]
  comps --> ui["components/ui · shared · layout"]
```

| Layer           | Where                                                                                      | Does                                                                                  |
| --------------- | ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------- |
| **Routing**     | `src/app/**/page.tsx`, `layout.tsx`                                                        | URL → feature page, metadata. No logic                                                |
| **Route guard** | `src/proxy.ts`                                                                             | Sends signed-out visitors to `/sign-in`                                               |
| **Screen**      | `features/<f>/<f>-page.tsx`                                                                | Composes one page from its components, hooks and data                                 |
| **Components**  | `features/<f>/components/`                                                                 | UI used only by that feature                                                          |
| **Hooks**       | `features/<f>/hooks/`                                                                      | State and effects for that feature (`useAccount`, `useFinishAuth`, `useSignOut`)      |
| **Logic**       | `features/<f>/lib/`                                                                        | Pure functions and Zod schemas, unit-tested                                           |
| **Service**     | `services/fairquote/fairquote.service.ts`                                                  | What pages call: `getFairPrice`, `getShowroomComparison`… Picks live API or demo data |
| **API client**  | `services/fairquote/api-client.ts`                                                         | HTTP to the backend: bearer token, paise → rupees, problem+json errors                |
| **Models**      | `services/fairquote/models.ts`                                                             | Types every page works with (`FairPrice`, `Showroom`, …)                              |
| **Demo**        | `services/fairquote/demo/`                                                                 | Demo data and the same Telangana rules as the API                                     |
| **State**       | `providers/`                                                                               | Workspace store (localStorage), current quote check, UI store                         |
| **Shared UI**   | `components/ui` (primitives), `components/shared` (app parts), `components/layout` (shell) | Reused across features                                                                |

### Folder

```
client/src/
├── proxy.ts                      route protection (Clerk)
├── app/                          routing only
│   ├── layout.tsx                ClerkProvider + providers
│   ├── (app)/                    signed-in shell: sidebar, top bar, mobile nav
│   │   ├── page.tsx              → features/dashboard
│   │   ├── calculator/ compare/ quote-checker/ negotiation-pack/ settings/ how-we-calculate/
│   └── (auth)/                   sign-in, sign-up, reset, sso-callback
├── features/
│   ├── <feature>/
│   │   ├── <feature>-page.tsx
│   │   ├── components/
│   │   ├── hooks/
│   │   └── lib/
│   ├── auth/  account/  dashboard/  calculator/  compare/  quote-checker/
│   └── negotiation-pack/  settings/  how-we-calculate/
├── services/fairquote/           data layer (import only from "@/services/fairquote")
│   ├── fairquote.service.ts  api-client.ts  models.ts  config.ts  index.ts
│   └── demo/                     demo-data.ts  demo-pricing.ts  telangana-rules.ts
├── providers/                    stores and context
├── components/                   ui/  shared/  layout/
├── hooks/                        generic hooks (useCountUp, useCopyToClipboard)
├── config/                       site, navigation, clerk
└── lib/                          format, motion, price-split, cn()
```

### Following a screen: `/calculator`

`proxy.ts` (signed in?) → `app/(app)/calculator/page.tsx` → `features/calculator/calculator-page.tsx`
→ `components/calculator-form.tsx` (validated by `lib/schema.ts`, defaults from `useAccount()`)
→ `getFairPrice()` in `services/fairquote` → `api-client.ts` (with the session token) or
`demo/demo-pricing.ts` → `components/charge-breakdown.tsx`.

The top bar's **Live prices / Demo data** badge says which source answered.

### Rules

- A component used by one feature lives in that feature; by several, in `components/shared`.
- Pages never import `services/fairquote/*` internals, only `@/services/fairquote`.
- Pages read the signed-in user through `useAccount()`, never Clerk directly.
- Tests sit next to the code they test.
