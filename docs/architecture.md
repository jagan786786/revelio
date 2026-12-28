# Code structure

How the code is laid out, what each layer does, and how to follow a request from the
browser to the database and back. For sign-in and security, see [auth.md](auth.md). For the
design patterns used, how the backend behaves with many requests and many processes, and the
checklist for new backend code, see [design-review.md](design-review.md); for the frontend,
[frontend-guide.md](frontend-guide.md).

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
  registry --> routes["routes/<br/>URL · guard · limit"]
  routes --> guard["shared/middleware/auth.ts<br/>requireUser / requireRole"]
  guard --> controller["controllers/<br/>parse · call · reply"]
  controller --> schemas["dto/*.request.ts<br/>Zod"]
  controller --> service["services/<br/>use cases"]
  controller --> mapper["dto/*.response.ts<br/>model → JSON"]
  service --> engine["engine/*.ts<br/>pure rules"]
  service --> repo{{"repositories/<br/>interface"}}
  pg["*.pg-repository.ts<br/>SQL"] -. implements .-> repo
  pg --> db[(Postgres)]
  service -. throws .-> errors["errors/"]
  errors -. become .-> handler["shared/plugins/error-handler.ts<br/>problem+json"]
```

| Layer          | File                              | Does                                                                                            | Must not                    |
| -------------- | --------------------------------- | ----------------------------------------------------------------------------------------------- | --------------------------- |
| **Routes**     | `routes/`                         | Maps a method + URL to a controller method, with its guard and rate limit                       | Contain logic               |
| **Controller** | `controllers/`                    | Parses the request with a schema, calls **one** service method, replies with `ok()`/`created()` | Hold business rules or SQL  |
| **DTO (in)**   | `dto/*.request.ts`                | Zod shapes for queries and bodies (what a valid request is)                                     | Know about HTTP replies     |
| **DTO (out)**  | `dto/*.response.ts`               | Domain model → response JSON (field names, paise)                                               | Fetch anything              |
| **Service**    | `services/`                       | The use case: load data, run rules, raise domain errors                                         | Import Fastify or write SQL |
| **Engine**     | `engine/*.ts`                     | Pure calculations: same input, same output                                                      | Do I/O or read the clock    |
| **Repository** | `repositories/*.repository.ts`    | Interface: what the service needs from storage                                                  | Know which database         |
|                | `repositories/*.pg-repository.ts` | Postgres version of it: parameterised SQL, rows → models                                        | Contain business rules      |
| **Model**      | `models/`                         | Domain types and constants                                                                      | Do anything                 |
| **Errors**     | `errors/`                         | Errors with a stable `code` and the HTTP `status` they answer with                              |                             |

Each feature's `index.ts` is its front door: it builds the controller and mounts the routes,
and is the only file other code imports. Rule of direction: routes → controller → service → repository/engine → model. Nothing points
back up. `features/` may import `shared/`; `shared/` never imports a feature; features never
import each other.

### Folder

```
backend/src/
├── server.ts                 1. starts the process: config → database → container → app → listen
├── worker.ts                 or: the background work alone (background.ts), without the API
├── container.ts              2. opens the Database + Clerk singletons, creates repositories and services
├── app.ts                    3. Fastify settings + plugins + routes
├── routes.ts                 4. THE list of every URL, and which feature owns it
├── config/env.ts             environment variables → typed config
│
├── features/                 one folder per feature, every feature laid out the same way
│   ├── fair-price/
│   │   ├── index.ts                      entry point: the only file others import
│   │   ├── routes/fair-price.routes.ts   URL → controller method (+ login check, rate limit)
│   │   ├── controllers/fair-price.controller.ts   read request → call service → reply
│   │   ├── dto/fair-price.request.ts     what a valid request looks like (Zod)
│   │   ├── dto/fair-price.response.ts    model → JSON reply
│   │   ├── services/fair-price.service.ts         business logic (use cases)
│   │   ├── engine/pricing-engine.ts      pure calculation: road tax, registration, …
│   │   ├── repositories/fair-price.repository.ts     interface: what we need from storage
│   │   ├── repositories/fair-price.pg-repository.ts  the SQL (Postgres)
│   │   ├── repositories/fair-price.cached-repository.ts  DECORATOR: caches reference data
│   │   ├── models/fair-price.model.ts    types: Variant, Location, TaxRule, FairPrice, …
│   │   ├── errors/fair-price.errors.ts   what can go wrong, with its HTTP status
│   │   └── testing/                      fixtures + in-memory repository (tests only)
│   ├── price-management/    publish, import, correct and withdraw ex-showroom prices
│   ├── tax-rules/           read, preview, add, replace and undo rules, open states
│   ├── insurance/           replace and undo insurance bands
│   ├── account/              GET /v1/me, /v1/me/data (export, erase)   PERSONAL_DATA_TABLES: every user_id table
│   ├── quote-audit/          POST /v1/quote-audits   engine/ (Strategy per line kind), models/ (FairPriceSource port)
│   ├── showrooms/            GET /v1/showrooms(/:id, /:id/prices), /v1/nearby-showrooms, admin quotes, reviews and import   engine/ (offer evaluator + reason rules, ranking strategies, offer visibility)
│   ├── enquiries/            POST/GET /v1/enquiries, admin inbox, notes   status STATE MACHINE, notifiers/ (Observer + Composite), alerts/ (email), data retention
│   ├── catalogue/            admin showrooms, cars and areas (RTOs, pincodes)
│   ├── activity/             GET /v1/admin/activity: who changed what
│   ├── overview/             GET /v1/admin/overview: what needs attention
│   ├── team/                 /v1/admin/team: staff roles, kept in Clerk
│   ├── price-checks/         a buyer's saved checks (idempotent upsert)
│   ├── saved-quotes/         a buyer's named quotes; every version kept as it was
│   ├── quote-comparison/     POST /v1/quote-comparisons   engine/ (which may be ranked, and why not)
│   ├── price-reports/        "this amount is wrong", the reference, and our answer
│   ├── purchase-reports/     what a buyer paid, the evidence, review, taking it back
│   ├── price-intelligence/   market figures   engine/ (median, months, coverage, unusual prices); reads its sources through ports
│   ├── wishlist/             the shortlist, and who hears about a lower price
│   ├── dealers/              verification, branches, people, a branch's numbers
│   ├── inventory/            a branch's stock, and when it was last counted
│   ├── quote-requests/       private prices from several showrooms   engine/ (deadlines, what can be chosen); makes an enquiry through a port
│   ├── test-drives/          demo cars, times and bookings   engine/ (when one can be booked or changed)
│   ├── finance/              POST /v1/loan-estimates   engine/ (whole paise)
│   ├── ownership-cost/       POST /v1/ownership-estimates   uses the loan sum through a port
│   ├── app-errors/           a page broke in a browser: log, count, alert
│   ├── notifications/        in-app notifications + settings; listens to enquiries and showrooms, and to the dealers' side
│   └── health/               GET /healthz, /readyz, /metrics   index.ts, routes/, controllers/
│
├── ops/                      run by hand: backup and restore check, load test, test alert
│
└── shared/                   reusable code every feature may use (never imports a feature)
    ├── auth/clerk.ts                 SINGLETON: the one Clerk connection (verifier + API client)
    ├── auth/token-verifier.ts        checks Clerk login tokens; reads and sets staff roles
    ├── activity/record-activity.ts   writes the activity log, in the change's own transaction
    ├── domain/admin-entry.ts         checks on what admins type (dates, unusual amounts)
    ├── database/import-rows.ts       many rows from a file: all saved, or none
    ├── database/visible-offer.ts     SQL for "a buyer may see this quote", used by every such read
    ├── database/quote-for-buyer.ts   SQL for which of a showroom's quotes a buyer gets to see
    ├── database/rule-coverage.ts     refuses a change that leaves a car without exactly one rule
    ├── database/branch-access.ts     who may act for a dealer's branch, held until the change is stored
    ├── database/assign-work.ts       giving a request, enquiry or test drive to one person of a branch
    ├── domain/benefits.ts            what a quote gives, and what everyone pays (public and private quotes)
    ├── domain/stock.ts               when stock is too old to rely on, and what a buyer is told
    ├── domain/nearby.ts              how far "nearby" is, for the Showrooms page and for alerts
    ├── monitoring/                   metrics.ts (counts, times), alert-monitor.ts, on-call.ts
    ├── email/email-sender.ts         sends email (through Brevo)
    ├── middleware/auth.ts            requireUser, requireRole, principalOf
    ├── errors/idempotency.ts         one retry key, one change: a second use with other content is refused
    ├── domain/offers-changed.ts      the event that a showroom's quotes on show may have changed
    ├── domain/charge-lines.ts        the charges a quote can have, for every feature that reads one
    ├── errors/problem.ts             error → problem+json
    ├── errors/http-errors.ts         httpErrors.unauthorized(), .forbidden(), .notFound(), …
    ├── http/reply.ts                 ok(reply, body, cache), created(reply, body)
    ├── http/cache.ts                 Cache-Control values
    ├── http/feature.ts               defineFeature(): the contract each feature's index.ts follows
    ├── validation/parse.ts           parseOrThrow(schema, input) → 400 with every bad field
    ├── plugins/                      security.ts (headers, CORS, rate limit), error-handler.ts
    ├── database/database.ts          SINGLETON: the one Postgres pool (connect, instance, disconnect)
    ├── database/transaction.ts       withTransaction(): commit / rollback on one connection
    ├── database/open-account.ts      withOpenAccount(): save a person's data unless their account is closed
    ├── database/                     pool settings, migrations, CLI
    ├── cache/ttl-cache.ts            in-memory cache: expiry, single flight, size cap
    ├── outbox/outbox.ts              addToOutbox(): store an event with its change, now or for a later day
    ├── outbox/outbox-dispatcher.ts   delivers stored events, retrying until they succeed
    ├── logging/logger.ts             the one process logger (pino), shared by Fastify and services
    ├── logging/              the one process logger (pino)
    ├── utils/                        money.ts (paise), time.ts (India dates, Clock)
    └── testing/database.ts           throwaway Postgres for integration tests

backend/test/                        mirrors src/, one test file per subject
├── app.test.ts                      → src/app.ts
├── http/                            cross-feature HTTP policies (access, CORS, rate limits)
├── features/<name>/<layer>/…        → src/features/<name>/<layer>/…
└── shared/<area>/…                  → src/shared/<area>/…
```

### Ownership and tests

The [route registry](../backend/src/routes.ts) maps each URL to its feature.
The [container](../backend/src/container.ts) supplies the same pricing engine to the calculator,
quote audits, showroom comparisons and tax previews. The public price repository only reads data.
[Price management](../backend/src/features/price-management/) owns publishing, version locks and imports.
[Tax rules](../backend/src/features/tax-rules/) creates the initial insurance band in the transaction
that opens a state. [Insurance](../backend/src/features/insurance/) owns subsequent versions.
The rule list still includes insurance ranges.

Tests live in `backend/test/`, which mirrors `src/`, so the path of a test says which file it
covers: `test/features/fair-price/engine/pricing-engine.test.ts` tests
`src/features/fair-price/engine/pricing-engine.ts`. HTTP scenarios go in the feature's
`routes/` folder of the mirror and SQL tests beside the mirrored repository; cross-cutting HTTP
policies go in `test/http/`. Use `*.integration.test.ts` for real PostgreSQL. Each integration
file starts with a fresh database, so set up its own prerequisites.

Fixtures, fakes and helpers stay **inside `src/`**, next to the code they stand in for, because
the app's own types and layering rules apply to them: feature fakes in
`features/<name>/testing/`, app wiring in `src/testing/`, generic database helpers in
`shared/testing/`. Everything under a `testing/` folder is excluded from the build.

Run a single feature from `backend/` with `npm test -- test/features/fair-price` or
`npm run test:integration -- test/features/price-management`.

### Singletons: one database pool, one Clerk connection

`shared/database/database.ts` and `shared/auth/clerk.ts` use the **singleton pattern**: a private
constructor, a static `connect()` / `init()` that creates the instance on the first call and returns
the same one after that, `instance()` to read it, and `disconnect()` / `reset()` to close it.

- **Why:** a Postgres pool holds real connections and has a connection limit; Clerk caches its
  signing keys. Creating either per request would waste connections and refetch keys.
- **Where they are created:** only in `container.ts`, at start-up. `server.ts` closes the database
  on shutdown.
- **How code gets them:** still through constructors (`new PostgresFairPriceRepository(database.pool)`,
  `verifier` in route dependencies). Services and repositories never call `Database.instance()`
  themselves, so tests can hand them a fake or a throwaway database.

### Following a request: `GET /v1/fair-price?variantId=thar-lx-4wd-at&pincode=500084`

| Step | File                                                                 | What happens                                            | A bug here looks like                                                |
| ---- | -------------------------------------------------------------------- | ------------------------------------------------------- | -------------------------------------------------------------------- |
| 1    | `shared/plugins/security.ts`                                         | Request id assigned, CORS checked, IP limit counted     | 429, CORS error in the browser                                       |
| 2    | `routes.ts` → `routes/fair-price.routes.ts`                          | URL matched to `controller.getFairPrice`                | 404 `route_not_found`                                                |
| 3    | `controllers/fair-price.controller.ts` + `dto/fair-price.request.ts` | Query parsed: pincode is 6 digits, variant id is a slug | 400 `invalid_request` with `errors[]`                                |
| 4    | `services/fair-price.service.ts`                                     | Loads variant + location, then price, rules, insurance  | 404 `variant_not_found`, `pincode_not_served`, `price_not_available` |
| 5    | `repositories/fair-price.pg-repository.ts`                           | The SQL                                                 | 500, or wrong data                                                   |
| 6    | `engine/pricing-engine.ts`                                           | Picks one rule per charge, adds it up                   | wrong amount, 422 `rule_not_available`, 500 `rule_conflict`          |
| 7    | `dto/fair-price.response.ts`                                         | Model → JSON in paise                                   | wrong field name or unit                                             |
| 8    | `shared/plugins/error-handler.ts`                                    | Any throw becomes problem+json with `requestId`         | —                                                                    |

**Debugging tips**

- Every response has an `X-Request-Id` header, and every error body has a `requestId`. Search the
  logs for it.
- `npm run dev` prints the full route table at start-up.
- The error `code` tells you the layer: `invalid_request` = schema; `*_not_found` and
  `*_not_available` = service/data; `unauthenticated`/`forbidden` = middleware;
  `internal_error` = a bug (the log has the stack).
- To test a layer alone (all under `test/features/fair-price/`): engine →
  `engine/pricing-engine.test.ts`; service → `services/fair-price.service.test.ts` with the
  in-memory repository; HTTP → `routes/fair-price.test.ts` (the real app, in memory); SQL →
  `npm run test:integration`.

### Adding an endpoint

Example: `GET /v1/variants/:id`.

1. **DTO**: add `variantParams` to `dto/fair-price.request.ts`.
2. **Service**: add `getVariant(id)` to `services/fair-price.service.ts`; throw `VariantNotFoundError`
   when the repository returns `null`.
3. **Repository**: use (or add) `findActiveVariant` in the interface and the Postgres version.
4. **Controller**: add `getVariant` in `controllers/`: parse params → call service → `ok(reply, toVariantJson(v))`.
5. **Route**: `app.get("/v1/variants/:id", controller.getVariant)` in `routes/fair-price.routes.ts`, and
   add the line to the table at the top of `routes.ts`.
6. **Tests**: in `test/features/fair-price/`, a service test with the in-memory repository and one
   request in `routes/fair-price.test.ts`.

### Adding a feature

Copy the layout of `features/fair-price/` into `features/<name>/` and keep only the folders it
needs (`health/` has just `routes/` and `controllers/`). Export a `defineFeature({ name, register })`
from its `index.ts`, build its services in `container.ts`, and add it to the `features` list in
`routes.ts`. Nothing else changes.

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
  fpage --> svc["services/fairquote<br/>pricing/pricing.service.ts"]
  svc --> client["pricing/pricing.api.ts"] --> api[(FairQuote API)]
  fpage --> stores["providers/<br/>workspace store, quote check"]
  comps --> ui["components/ui · shared · layout"]
```

| Layer           | Where                                                                                      | Does                                                                                        |
| --------------- | ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------- |
| **Routing**     | `src/app/**/page.tsx`, `layout.tsx`                                                        | URL → feature page, metadata. No logic                                                      |
| **Route guard** | `src/proxy.ts`                                                                             | Sends signed-out visitors to `/sign-in`, except from the pages open to everybody            |
| **Screen**      | `features/<f>/<f>-page.tsx`                                                                | Composes one page from its components, hooks and data                                       |
| **Components**  | `features/<f>/components/`                                                                 | UI used only by that feature                                                                |
| **Hooks**       | `features/<f>/hooks/`                                                                      | State and effects for that feature (`useAccount`, `useFinishAuth`, `useSignOut`)            |
| **Logic**       | `features/<f>/lib/`                                                                        | Pure functions and Zod schemas, unit-tested                                                 |
| **Service**     | `services/fairquote/<domain>/<domain>.service.ts`                                          | What the pages call; more than one request where needed                                     |
| **API client**  | `services/fairquote/<domain>/<domain>.api.ts`                                              | Sends requests through `http/request.ts`, which handles session tokens and errors           |
| **Models**      | `services/fairquote/<domain>/<domain>.types.ts`                                            | Types every page works with (`FairPrice`, `Showroom`, …)                                    |
| **Mappers**     | `services/fairquote/<domain>/<domain>.mapper.ts`                                           | API JSON (paise) → models (rupees); contact links allow-listed                              |
| **Test data**   | `services/fairquote/testing/`                                                              | Made-up cars and quotes for unit tests. The app can't import it (`eslint.config.js`)        |
| **State**       | `providers/`                                                                               | Workspace store and quote check (per-user browser storage, `lib/user-storage.ts`), UI store |
| **Shared UI**   | `components/ui` (primitives), `components/shared` (app parts), `components/layout` (shell) | Reused across features                                                                      |

### Folder

```
client/src/
├── proxy.ts                      route protection (Clerk)
├── app/                          routing only
│   ├── layout.tsx                ClerkProvider + providers
│   ├── (app)/                    the website: header, footer, bottom bar on phones
│   │   ├── page.tsx              → features/home
│   │   ├── cars/ (all, one)  compare-cars/  showrooms/ (near you, one)   open to everybody
│   │   ├── my-purchase/          → features/dashboard
│   │   ├── calculator/ compare/ quote-checker/ negotiation-pack/ settings/ how-we-calculate/
│   │   ├── saved-quotes/ quote-comparison/ price-reports/ wishlist/ costs/ budget/ market/ purchases/
│   │   ├── quote-requests/ test-drives/
│   │   └── notifications/  location/
│   ├── (work)/                   sidebar and top bar, for staff and dealers
│   │   ├── dealer/ (home, requests, leads, appointments, inventory, team)
│   │   └── admin/ (home, dealers, prices, offers, price-reports, market, purchases, enquiries, catalogue, areas, rules, team, activity)
│   └── (auth)/                   sign-in, sign-up, reset, sso-callback
├── features/
│   ├── <feature>/
│   │   ├── <feature>-page.tsx
│   │   ├── components/
│   │   ├── hooks/
│   │   └── lib/
│   ├── home/  cars/ (all cars, one car, side by side)  showrooms/ (near you, one)  place/ (where the buyer is)
│   ├── auth/  account/  purchase/ (what is being bought, showrooms near it)  dashboard/  calculator/  compare/  quote-checker/
│   ├── negotiation-pack/  settings/  how-we-calculate/  enquiries/  notifications/  legal/
│   ├── saved-quotes/  quote-comparison/  price-reports/  wishlist/  costs/ (loan, five years)  budget/
│   ├── quote-requests/  test-drives/ (the buyer's side)  dealer-portal/ (everything under /dealer)
│   ├── market/ (price trends)  purchase-reports/ (what I paid)
│   └── admin-shell/ (shared by the admin pages)  admin-home/  admin-prices/  admin-offers/
│       admin-enquiries/  admin-catalogue/  admin-areas/  admin-rules/  admin-team/  admin-activity/  admin-price-reports/  admin-dealers/  admin-market/  admin-purchases/
├── services/fairquote/           data layer (import only from "@/services/fairquote")
│   ├── pricing/                  pricing.api.ts, pricing.mapper.ts, pricing.service.ts, pricing.queries.ts, pricing.types.ts, index.ts
│   ├── browse/                   every car, showrooms near by, one showroom: what needs no account
│   ├── quote-audit/  showrooms/  enquiries/  account/  notifications/  catalogue/  admin/  price-checks/
│   ├── saved-quotes/  quote-comparison/  price-reports/  wishlist/  costs/
│   ├── dealers/  inventory/  quote-requests/  test-drives/  market/  purchase-reports/
│   ├── http/                     transport, bearer tokens, errors, currency helpers
│   ├── config.ts  session.ts  live-api.ts  query-keys.ts  index.ts
│   └── testing/                  made-up data, for tests only
├── providers/                    stores and context (workspace, quote check, price history)
├── components/                   ui/  shared/  layout/
├── hooks/                        generic hooks (useCountUp, useCopyToClipboard)
├── config/                       site, navigation, clerk
└── lib/                          format, motion, price-split, cn()

client/test/                      mirrors src/, one test file per subject
├── setup.ts                      jsdom shims, loaded before every file
├── lib/format.test.ts            → src/lib/format.ts
├── features/compare/compare-page.test.tsx   → src/features/compare/compare-page.tsx
└── services/fairquote/…          api, mapper and service tests per domain
```

### Following a screen: `/calculator`

`proxy.ts` (signed in?) → `app/(app)/calculator/page.tsx` → `features/calculator/calculator-page.tsx`
→ `components/calculator-form.tsx` (validated by `lib/schema.ts`, defaults from `useAccount()`)
→ `getFairPrice()` in `services/fairquote` → `pricing/pricing.api.ts` (with the session token) or
`demo/demo-pricing.ts` → `components/charge-breakdown.tsx`.

The [calculator hook](../client/src/features/calculator/hooks/use-calculator-page.ts) starts
with a demo calculation. A valid submission uses the configured source. On failure it keeps
the previous result. Both the calculator and [quote audit](../client/src/services/fairquote/quote-audit/quote-audit.mapper.ts)
use [toFairPrice](../client/src/services/fairquote/pricing/pricing.mapper.ts) for API paise, labels
and rupee totals. Check that mapper when the API amount is right and the screen is wrong.

Tests live in `client/test/`, which mirrors `src/`: API, mapping and query tests under the
matching service domain, screen tests under the page, component or hook they cover. A test
imports its subject through `@/…`, so moving a file does not rewrite its test's imports. Run
`npm test -- test/features/calculator test/services/fairquote/pricing` from `client/` to check
both sides of the calculator.

### Rules

- A component used by one feature lives in that feature; by several, in `components/shared`.
- Pages never import `services/fairquote/*` internals, only `@/services/fairquote`.
- Pages read the signed-in user through `useAccount()`, never Clerk directly.
- Tests sit next to the code they test.
