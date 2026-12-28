# FairQuote API

The backend for FairQuote. This first version ships one feature end to end: the **fair
on-road price engine**. Give it a car, a pincode and how the buyer is paying, and it returns
every charge that is fixed by the manufacturer or by law, the market range for insurance, and
the fair on-road range, each line with how it was calculated and where the rule comes from.

It is the baseline every other feature builds on: the quote checker compares a dealer's
proforma against it, and showroom comparison ranks dealers by how far above it they quote.

- [Quick start](#quick-start)
- [API](#api)
- [Architecture](#architecture)
- [Data model](#data-model)
- [How a charge is chosen](#how-a-charge-is-chosen)
- [Security](#security)
- [Testing](#testing)
- [Design decisions](#design-decisions)
- [Known limits](#known-limits)

## Quick start

**With Docker** (Postgres, migrations, places and the API):

```sh
cd backend
docker compose up --build
curl "http://localhost:8080/v1/places?q=bhubaneswar"
```

**Without Docker** (Node 22+, Postgres 14+ with the `btree_gist` extension available):

```sh
cd backend
npm ci
cp .env.example .env        # set DATABASE_URL
npm run db:migrate          # migrations, and the pincodes of ten states
npm run dev                 # http://localhost:8080, reloads on change
```

| Script                      | What it does                                          |
| --------------------------- | ----------------------------------------------------- |
| `npm run dev`               | Start with reload, reading `.env`                     |
| `npm run build` / `start`   | Compile to `dist/` / run the compiled app             |
| `npm run start:worker`      | The background work in a process of its own           |
| `npm run db:migrate`        | Pending migrations, then places (`data/places`)       |
| `npm run db:retire-demo`    | Takes the old made-up cars and showrooms off the app  |
| `npm run check`             | Typecheck, lint, unit tests                           |
| `npm run test:integration`  | Postgres tests (needs `TEST_DATABASE_URL`, see below) |
| `npm run db:backup`         | A dump, and a description of what it holds            |
| `npm run db:verify-restore` | Restore it into an empty database and compare         |
| `npm run alerts:test`       | Send the on-call owner a test alert                   |
| `npm run db:coverage`       | What has no price, which rules nobody checked         |
| `npm run smoke:test`        | Right after a release: does it work, is it closed     |
| `npm run load:test`         | Play buyers against a copy, and print the p95         |

## API

All responses are JSON. Money is always **integer paise** in fields ending in `Paise`
(₹15,25,000 is `152500000`), so the unit is never ambiguous and no float crosses the wire.

| Method & path                                                                | Auth                  | Purpose                                                                                                                                                                         |
| ---------------------------------------------------------------------------- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /v1/variants`                                                           | —                     | Cars we can price                                                                                                                                                               |
| `GET /v1/fair-price`                                                         | —                     | Fair on-road breakdown                                                                                                                                                          |
| `GET /v1/me`                                                                 | user                  | The signed-in caller: user id, role, session                                                                                                                                    |
| `POST /v1/quote-audits`                                                      | —                     | A dealer quote checked line by line: fair amount, overcharge and verdict (fair / overcharged / refusable) per line, totals, and the whole fair price it was checked against     |
| `GET /v1/showrooms`                                                          | —                     | Showrooms near a pincode for a car, ranked (`sort=value\|price\|distance\|delivery`): what you pay, value price after included extras, reasons, badges, contacts, price history |
| `GET /v1/showrooms/:showroomId`                                              | —                     | One showroom: address, hours, contact, current offers                                                                                                                           |
| `GET /v1/showrooms/:showroomId/prices`                                       | —                     | One showroom's price for every car it has quoted, each with the fair price at the buyer's pincode                                                                               |
| `GET /v1/nearby-showrooms`                                                   | —                     | Showrooms of every brand around a pincode, in its state, nearest first, with the cars each has a quote for                                                                      |
| `POST /v1/enquiries`                                                         | user                  | Contact a showroom; needs an `Idempotency-Key` header; returns call / WhatsApp / email links                                                                                    |
| `GET /v1/enquiries`                                                          | user                  | My enquiries                                                                                                                                                                    |
| `GET /v1/showroom-offers/:offerId`                                           | —                     | Whether the quote an alert was about can still be had: `available`, `expired` or `withdrawn`                                                                                    |
| `GET /v1/states`                                                             | —                     | The states a buyer can choose, and how many cars have a price there                                                                                                             |
| `GET /v1/places?q=&state=`                                                   | —                     | Places by name, district or pincode                                                                                                                                             |
| `GET /v1/places/:pincode`                                                    | —                     | One place                                                                                                                                                                       |
| `GET /v1/coverage`                                                           | —                     | Where we have prices, and how many quotes for which car                                                                                                                         |
| `POST /v1/saved-quotes`, `GET`, `GET/DELETE …/:quoteId`, `POST …/versions`   | user                  | Keep a dealer's quote under a name, with every earlier version. The two `POST`s need an `Idempotency-Key`                                                                       |
| `POST /v1/quote-comparisons`                                                 | user                  | Two to four saved versions side by side: every charge, what each leaves out, and which is lowest                                                                                |
| `POST /v1/quote-requests` and below                                          | user                  | Private prices from up to five showrooms, and choosing one (an enquiry)                                                                                                         |
| `GET /v1/test-drive-slots`, `/v1/test-drives`                                | user                  | Free times, and booking, moving or cancelling one                                                                                                                               |
| `POST /v1/dealer-applications`, `/v1/dealer/…`                               | user, and works there | The dealers' side: every endpoint is in [api-security.md](../docs/api-security.md)                                                                                              |
| `GET /v1/admin/dealer-applications`, `…/decision`                            | admin                 | Verify dealers and their showrooms                                                                                                                                              |
| `GET /v1/wishlist`, `GET/PUT/DELETE …/:variantId`                            | user                  | Cars the buyer is thinking about, each for a pincode, with alerts if they want them                                                                                             |
| `POST /v1/price-reports`, `GET`                                              | user                  | Say that an amount we showed is wrong, and follow what became of it. Needs an `Idempotency-Key`                                                                                 |
| `POST /v1/purchase-reports`, `GET`, `GET …/showrooms`, `POST …/:id/withdraw` | user                  | What a buyer paid, from a quote they accepted. Needs an `Idempotency-Key` and consent                                                                                           |
| `GET /v1/market/trends`, `/cities`, `/insurance`, `/dealer-accuracy`         | —                     | Market figures by month; a month with too few dealers has no value and no counts                                                                                                |
| `GET /v1/admin/purchase-reports`, `POST …/:id/decision`                      | admin                 | Compare a purchase with its invoice; approving needs the invoice number                                                                                                         |
| `GET /v1/admin/market/reviews`, `POST …/:id/decision`                        | admin                 | Prices far from the usual one: do they count?                                                                                                                                   |
| `POST /v1/loan-estimates`                                                    | —                     | Monthly instalment, interest and total repayment; the first five years' interest and what is owed then                                                                          |
| `POST /v1/ownership-estimates`                                               | —                     | What a car costs over five years: price, interest and running costs, less resale                                                                                                |
| `GET /v1/budget-matches`                                                     | —                     | Cars whose on-road price fits a budget: all of the range, or only its low end                                                                                                   |
| `GET /v1/cars`                                                               | —                     | Every car with a price at a pincode, cheapest first, with its size, engine and mileage where we know them                                                                       |
| `GET /v1/variants/:variantId/photos`                                         | —                     | Every photo of a car's model: exterior, interior, then the 360° views                                                                                                           |
| `GET /v1/car-photos/:photoId`                                                | —                     | A car's photo (JPEG), while it is shown                                                                                                                                         |
| `POST /v1/nearest-pincode`                                                   | —                     | The pincode we cover closest to a point                                                                                                                                         |
| `GET /healthz`                                                               | —                     | Liveness: the process is up                                                                                                                                                     |
| `GET /metrics`                                                               | token                 | Prometheus metrics, when `METRICS_TOKEN` is set                                                                                                                                 |
| `GET /readyz`                                                                | —                     | Readiness: the database answers                                                                                                                                                 |

The admin endpoints (prices, quotes, price reports, imports, showrooms, cars, areas, enquiries, tax rules,
insurance, team, overview, activity) are listed at the top of `src/routes.ts`, and who may call
each is in [docs/api-security.md](../docs/api-security.md).

### `GET /v1/fair-price`

| Query         | Required | Values                                       |
| ------------- | -------- | -------------------------------------------- |
| `variantId`   | yes      | From `/v1/variants`, e.g. `thar-lx-4wd-at`   |
| `pincode`     | yes      | 6-digit Indian pincode                       |
| `ownerType`   | no       | `individual` (default) or `company`          |
| `paymentMode` | no       | `cash` (default) or `loan`                   |
| `asOf`        | no       | `YYYY-MM-DD`; defaults to today **in India** |

`asOf` lets the quote checker price a proforma on the day it was issued, with the price and
rules that applied that day.

**Caching.** With `asOf`, the response is cacheable for 5 minutes. Without it, the answer is
"today's price", so `Cache-Control` only allows caching until midnight in India and never
serves it stale: a CDN can't hand out yesterday's rules after a waiver or rate change ends.

```jsonc
// GET /v1/fair-price?variantId=thar-lx-4wd-at&pincode=500084&paymentMode=loan
{
  "variant": { "id": "thar-lx-4wd-at", "displayName": "Mahindra Thar LX 4WD AT", "fuel": "diesel", … },
  "location": { "pincode": "500084", "locality": "Kondapur", "rtoCode": "TG-07", "stateCode": "TG", … },
  "asOf": "2026-12-11",
  "currency": "INR",
  "fixed": {
    "lines": [
      { "component": "ex_showroom", "label": "Ex-showroom price", "amountPaise": 152500000, … },
      {
        "component": "road_tax",
        "label": "Road tax (lifetime)",
        "amountPaise": 27450000,
        "basis": "18% of ex-showroom ₹15,25,000",
        "source": "G.O.Ms. No. 53, Transport Dept, 13 Aug 2025 (Sixth Schedule)",
        "ruleId": 2
      },
      … road safety cess, registration, HSRP, smart card, TCS, hypothecation
    ],
    "totalPaise": 182315000
  },
  "insurance": { "lowPaise": 5337500, "highPaise": 8387500, "source": "…" },
  "onRoad": { "lowPaise": 187652500, "highPaise": 190702500 },
  "disclaimer": "…"
}
```

### Errors

Every error is an [RFC 9457](https://www.rfc-editor.org/rfc/rfc9457) problem with a stable
`code` to branch on and the `requestId` that appears in the logs:

```json
{
  "type": "about:blank",
  "status": 422,
  "title": "Unprocessable Content",
  "code": "rule_not_available",
  "detail": "We can't price road tax for a diesel car owned by a company in Telangana yet.",
  "requestId": "7c70a135-5327-455a-b415-1ec3404431d4"
}
```

| Status | `code`                                                                                                    |
| ------ | --------------------------------------------------------------------------------------------------------- |
| 400    | `invalid_request` (with an `errors` list of fields)                                                       |
| 401    | `unauthenticated`                                                                                         |
| 403    | `forbidden`                                                                                               |
| 404    | `variant_not_found`, `pincode_not_served`, `price_not_available`, `route_not_found`                       |
| 409    | `price_version_conflict`, `offer_changed`, `rule_gap`                                                     |
| 413    | `payload_too_large`                                                                                       |
| 422    | `rule_not_available`, `insurance_not_available`, `state_not_served`, `rules_incomplete`, `cannot_approve` |
| 429    | `rate_limited` (with `Retry-After`)                                                                       |
| 500    | `internal_error` (details only in the logs)                                                               |
| 503    | `not_ready`                                                                                               |

## Architecture

One deployable (a modular monolith), organised by feature and then by layer. The full map, with a
request walkthrough, debugging tips and how to add an endpoint, is in
[`docs/architecture.md`](../docs/architecture.md#backend).

```mermaid
flowchart LR
    client[Next.js app / CDN] --> registry["routes.ts<br/>every endpoint"]

    subgraph module["features/fair-price"]
        routes["routes/<br/>URL, guard, limit"] --> controller["controllers/<br/>parse, call, reply"]
        controller --> service["services/<br/>use cases"]
        service --> engine["engine/<br/>pure rules"]
        service --> repo{{"repositories/<br/>interface"}}
        pg["*.pg-repository.ts"] -. implements .-> repo
    end

    registry --> routes
    routes --> guard["shared/middleware/auth.ts"]
    pg --> db[(Postgres)]
```

| Layer             | Knows about                       | Doesn't know about        | Tested with                     |
| ----------------- | --------------------------------- | ------------------------- | ------------------------------- |
| `engine/`         | Models                            | Database, HTTP, the clock | Plain unit tests                |
| `services/`       | Engine, repository interface      | SQL, HTTP                 | In-memory fake repository       |
| `controllers/`    | Service, schemas, mapper, Fastify | SQL, business rules       | The real app in memory (inject) |
| `*.pg-repository` | SQL, `pg`                         | HTTP                      | A real, throwaway Postgres      |

```
backend/
├── migrations/      # Append-only SQL, applied in order
├── data/places/      # Every pincode of ten states, and how the file is made
└── src/           # see below
```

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
│   │   └── testing/                      fixtures + in-memory repository (tests only; the tests are in test/)
│   ├── price-management/    publish, import, correct and withdraw ex-showroom prices
│   ├── tax-rules/           read, preview, add, replace and undo rules, open states
│   ├── insurance/           replace and undo insurance bands
│   ├── account/              GET /v1/me          index.ts, routes/, controllers/
│   ├── quote-audit/          POST /v1/quote-audits   engine/ (Strategy per line kind), models/ (FairPriceSource port)
│   ├── showrooms/            GET /v1/showrooms(/:id), admin quotes + import   engine/ (offer evaluator + reason rules, ranking strategies)
│   ├── enquiries/            POST/GET /v1/enquiries   notifiers/ (Observer), ShowroomDirectory port
│   └── health/               GET /healthz, /readyz   index.ts, routes/, controllers/
│
└── shared/                   reusable code every feature may use (never imports a feature)
    ├── auth/clerk.ts                 SINGLETON: the one Clerk connection (verifier + API client)
    ├── auth/token-verifier.ts        checks Clerk login tokens
    ├── middleware/auth.ts            requireUser, requireRole, principalOf
    ├── errors/problem.ts             error → problem+json
    ├── errors/http-errors.ts         httpErrors.unauthorized(), .forbidden(), .notFound(), …
    ├── http/reply.ts                 ok(reply, body, cache), created(reply, body)
    ├── http/cache.ts                 Cache-Control values
    ├── http/feature.ts               defineFeature(): the contract each feature's index.ts follows
    ├── validation/parse.ts           parseOrThrow(schema, input) → 400 with every bad field
    ├── plugins/                      security.ts (headers, CORS, rate limit), error-handler.ts
    ├── database/database.ts          SINGLETON: the one Postgres pool (connect, instance, disconnect)
    ├── database/transaction.ts       withTransaction(): commit / rollback on one connection
    ├── database/                     pool settings, migrations, CLI
    ├── cache/ttl-cache.ts            in-memory cache: expiry, single flight, size cap
    ├── outbox/                       events stored with a change, delivered with retries
    ├── logging/logger.ts             the one process logger (pino), shared by Fastify and services
    ├── logging/              the one process logger (pino)
    ├── utils/                        money.ts (paise), time.ts (India dates, Clock)
    └── testing/database.ts           throwaway Postgres for integration tests

test/                                mirrors src/, one test file per subject
├── app.test.ts                      → src/app.ts
├── config/env.test.ts               → src/config/env.ts
├── http/                            cross-feature HTTP policies (access, CORS, rate limits)
├── features/<name>/<layer>/…        → src/features/<name>/<layer>/…
└── shared/<area>/…                  → src/shared/<area>/…
```

### Where does code go?

| You are adding…                       | It goes in                                                                                   |
| ------------------------------------- | -------------------------------------------------------------------------------------------- |
| A whole new feature                   | `features/<feature>/`, same folders, an `index.ts`; add it to `container.ts` and `routes.ts` |
| An endpoint                           | `routes/` + a method in `controllers/`, and a line in the `routes.ts` table                  |
| Request validation                    | `dto/<feature>.request.ts`                                                                   |
| A use case                            | `services/`                                                                                  |
| A rule or calculation                 | `engine/` (pure, no I/O)                                                                     |
| A query                               | `repositories/<feature>.pg-repository.ts`, behind the interface beside it                    |
| A response field                      | `dto/<feature>.response.ts`                                                                  |
| A new failure the client should see   | `errors/`, with its `status`                                                                 |
| Something two features would both use | `shared/`, and only once the second feature exists                                           |

The dependency rule is what keeps this readable: **routes → controller → service → repository,
`features/` may import `shared/`, never the other way round, and never another feature.**

## Data model

```mermaid
erDiagram
    states ||--o{ rtos : has
    rtos ||--o{ pincodes : covers
    brands ||--o{ models : makes
    models ||--o{ variants : has
    variants ||--o{ ex_showroom_prices : "priced over time"
    states ||--o{ ex_showroom_prices : in
    states ||--o{ insurance_bands : in
    tax_rules }o--|| states : "jurisdiction (country / state / RTO)"
```

- **Location chain.** A buyer gives a pincode; tax depends on the RTO that registers the car
  and its state, so `pincode → RTO → state` is walked on every request.
- **Versioned, never overwritten.** Prices, rules and insurance bands each carry a
  `valid_during daterange`. A new price closes the old one; history stays. A Postgres
  **exclusion constraint** makes overlapping versions impossible, so there is exactly one
  price for a car in a state on any day, guaranteed by the database, not by application code.
- **Money is `bigint` paise, rates are integer basis points** (1,700 bps = 17%).
- **Rules are data.** A rule row says where it applies, to whom (price band, fuel, owner type,
  payment mode; `NULL` = any), what to charge (a percentage or a fixed amount), from when,
  and its `source_reference`. Adding a state or a rate change is a new migration that a
  reviewer can check against the cited source, not a code change.

## How a charge is chosen

For each charge (road tax, cess, registration, HSRP, smart card, TCS, hypothecation):

1. Keep rules valid on `asOf` whose conditions match the car and buyer.
2. Keep the most specific jurisdiction: **RTO > state > country**.
3. Keep the highest `priority`. This is how a time-boxed waiver overrides the normal slab:
   the Telangana EV waiver has priority 10 and ends on 1 Jan 2027, after which the normal
   slab applies again with no code change.
4. Exactly one rule must remain. No rule for road tax or registration means our data has a
   gap, so the API answers `422` instead of guessing. Two equal winners is a data bug: `500`,
   logged with the rule ids.

## Security

| Concern            | What's in place                                                                             |
| ------------------ | ------------------------------------------------------------------------------------------- |
| Authentication     | Clerk session tokens, verified for signature, expiry and **authorized party**               |
| Authorization      | Role (admin, editor, support) from Clerk `publicMetadata`; permission per route; 401 vs 403 |
| Rate limiting      | Per signed-in buyer (per IP if not), 60/min; 600/min per IP in total; `429` + `Retry-After` |
| Client IP spoofing | `X-Forwarded-For` trusted only for `TRUSTED_PROXY_HOPS` proxies                             |
| Input              | Strict zod schemas: unknown fields rejected, sizes and ranges bounded                       |
| SQL injection      | Parameterised queries only                                                                  |
| Payload abuse      | 16 KB body limit; request, connection and statement timeouts                                |
| Browser            | CSP `default-src 'none'`, nosniff, frame-ancestors none, HSTS in production                 |
| CORS               | Explicit origin allowlist; bearer tokens, no cookies                                        |
| Information leaks  | 5xx bodies are generic; details go to logs with the request id                              |
| Secrets in logs    | `Authorization` and `Cookie` headers redacted; no query strings, no refused rows            |
| Audit              | `admin_activity`: who changed what, written in the same transaction as the change           |
| Container          | Non-root user, production dependencies only                                                 |

### Email, quote age and data retention (optional)

| Variable                  | Purpose                                                                                                                                                          |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ENQUIRY_ALERT_EMAILS`    | Who gets an email for each new enquiry (comma-separated). Unset: nobody                                                                                          |
| `SHOWROOM_ENQUIRY_EMAILS` | `on`: email each new enquiry to its showroom, with the buyer's name and number. Default `off`                                                                    |
| `SECOND_PERSON`           | `required` (default): nobody approves a quote, or confirms a showroom's contact, that they entered. `off` while one person does everything                       |
| `MARKET_MIN_SHOWROOMS`    | Different dealers a market figure needs. Default 5, which is the least                                                                                           |
| `MARKET_MIN_PURCHASES`    | Matched purchases a dealer needs before their accuracy shows. Default 10, which is the least                                                                     |
| `MARKET_UNUSUAL_PERCENT`  | From how far off the usual price a reviewer looks at one. Default 15                                                                                             |
| `ENQUIRY_KEEP_DAYS`       | Days a closed enquiry keeps the buyer's name, number and message. Default 0: for ever                                                                            |
| `BREVO_API_KEY`           | A [Brevo](https://www.brevo.com) API key (`xkeysib-…`; [steps](../docs/operations.md#email)). With `EMAIL_FROM`, buyers get an email when their enquiry moves on |
| `EMAIL_FROM`              | The sender, on a domain verified with Brevo: `Name <address>`                                                                                                    |
| `BREVO_WEBHOOK_TOKEN`     | A token of 32 characters or more, given to Brevo with the webhook. Turns on `POST /v1/webhooks/brevo`: an enquiry whose email comes back returns to the inbox    |
| `APP_URL`                 | The app's address, for the links in emails                                                                                                                       |
| `QUOTE_OLD_AFTER_DAYS`    | From this age a quote is listed as "getting old" on the admin home. Default 15                                                                                   |
| `QUOTE_HIDDEN_AFTER_DAYS` | From this age buyers don't see it. Default 45                                                                                                                    |
| `ON_CALL_EMAILS`          | Who is emailed when the API is in trouble (needs the Brevo variables)                                                                                            |
| `METRICS_TOKEN`           | Turns `GET /metrics` on                                                                                                                                          |

### Setting up Clerk for the admin route

1. Create an application at [dashboard.clerk.com](https://dashboard.clerk.com) and copy the
   **secret key** into `CLERK_SECRET_KEY`. Set `CLERK_AUTHORIZED_PARTIES` to your web app's
   origin(s).
2. **Sessions → Customize session token**, add: `{ "metadata": "{{user.public_metadata}}" }`
3. On your own user, set public metadata `{ "role": "admin" }`. Everyone after you is added on
   the app's Team page (admin, editor or support).
4. Sign in from the web app, get a token with `await getToken()`, and send it as
   `Authorization: Bearer <token>`.

Optional: set `CLERK_JWT_KEY` (the PEM public key from the dashboard) to verify tokens
without a network call to Clerk.

## Testing

```sh
npm run check                                              # typecheck, lint, unit tests
TEST_DATABASE_URL=postgres://user:pass@localhost:5432/postgres npm run test:integration
```

Tests live in `test/`, which mirrors `src/`, so a test's path says which file it covers.
The paths below are relative to `test/`.

| Suite                                                                                   | Covers                                                                                                           |
| --------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `shared/utils/money.test.ts`                                                            | Rounding, branded types, Indian formatting                                                                       |
| `features/fair-price/engine/pricing-engine.test.ts`                                     | Slab edges, TCS threshold, loan-only charges, EV waiver expiry, cess start date, RTO override, conflicting rules |
| `features/fair-price/services/fair-price.service.test.ts`                               | India-date default and missing-data errors                                                                       |
| `config/env.test.ts`                                                                    | Defaults and rejected configuration                                                                              |
| `features/<name>/routes/*.test.ts`                                                      | Request validation, access, response bodies and status codes                                                     |
| `http/`                                                                                 | Cross-feature access, CORS, CSRF and rate limits                                                                 |
| `app.test.ts`                                                                           | Request IDs and unknown URLs                                                                                     |
| `features/fair-price/repositories/fair-price.pg-repository.integration.test.ts`         | Real SQL: migrations, location chain, date filtering, end-to-end price                                           |
| `features/price-management/repositories/price-record.pg-repository.integration.test.ts` | Version history and concurrent publishes                                                                         |
| `features/showrooms/engine/`                                                            | Ranking order, tie-breaks, badges, what a quote really costs, and amounts that look mistyped                     |
| `features/price-management/services/price-policy.test.ts`                               | Start dates, amounts far from the last price, and confirmations that no longer match the warning                 |
| `shared/domain/admin-entry.test.ts`                                                     | Date limits in India time, what counts as unusual, and where a dated version stands today                        |
| `shared/errors/`                                                                        | problem+json for every kind of failure, with nothing internal shown to a buyer                                   |
| `shared/validation/parse.test.ts`                                                       | Every invalid field reported at once, with the path the form needs                                               |
| `shared/auth/permissions.test.ts`                                                       | What each role may do, and that the table cannot change at runtime                                               |
| `shared/http/`                                                                          | Paging by position, and the Cache-Control value for each kind of reply                                           |

Fixtures, fakes and helpers stay inside `src/` next to the code they stand in for
(`features/<name>/testing/`, `src/testing/`, `shared/testing/`), so the app's own types and
layering rules apply to them; everything under a `testing/` folder is left out of the build.

Integration tests create a throwaway database per file (migrated, with the cars and showrooms of `shared/testing/fixtures.sql`) and drop it
after, so they never touch your data. CI runs both suites against `postgres:16`.

## Design decisions

- **TypeScript on Node, Fastify.** Same language as the web app, so the whole codebase can
  be reviewed by one person and types can be shared later. At MVP traffic the API is I/O
  bound; Node handles it comfortably.
- **No ORM.** Queries are a handful of explicit SQL statements; daterange operators and
  exclusion constraints are clearer in SQL than through an ORM.
- **A small migration runner of our own.** Ordered SQL files, one transaction each, an advisory
  lock, and checksums that refuse edited migrations. Fewer moving parts than a library.
- **Rule engine is pure.** All rule logic is testable without a database or a clock.
- **Auth behind an interface.** `TokenVerifier` hides Clerk; trying Firebase means writing
  one class.

## Known limits

- **Two figures are estimates**: the number plate's price and the insurance range (car websites, December
  2026). The other rules cite the order or Act they come from. The admin home lists every rule nobody
  has compared with that text yet; do it before launch.
- **Small department charges aren't counted**: receipts also show a service charge (about ₹400), postage
  (₹35) and temporary registration. We found no official list of them.
- **Prices only where somebody entered them.** Buyers can choose a place in ten states; only Telangana has tax
  rules. A new database has no cars, prices or showrooms: add them on the admin pages.
  [`data/pilot-hyderabad`](data/pilot-hyderabad/README.md) has real ones to start from.
- **Rate limits are per instance** unless `REDIS_URL` is set ([`docs/operations.md`](../docs/operations.md),
  "More than one process").
- No response cache beyond HTTP `Cache-Control`; add one if `/v1/fair-price` gets hot.
