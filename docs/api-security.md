# API security

Who may call what, and how the API and the app keep other sites out. Sign-in itself (Clerk,
sessions, passwords) is in [auth.md](auth.md).

## Access matrix

Every route declares its access in code (`config.access`); a route without one fails at
startup. Keep this table in step with the routes.

| Endpoint                                                                                                          | Access               | Permission                           | Admin network | Rate limit           |
| ----------------------------------------------------------------------------------------------------------------- | -------------------- | ------------------------------------ | ------------- | -------------------- |
| `GET /healthz`, `GET /readyz`                                                                                     | public               | —                                    | —             | none (load balancer) |
| `GET /metrics` (404 unless `METRICS_TOKEN` is set)                                                                | its own bearer token | —                                    | —             | none                 |
| `GET /v1/variants`                                                                                                | public               | —                                    | —             | global               |
| `GET /v1/fair-price`                                                                                              | public               | —                                    | —             | global               |
| `GET /v1/tax-rules?stateCode=` (the rules prices use today)                                                       | public               | —                                    | —             | global               |
| `POST /v1/quote-audits`                                                                                           | public               | —                                    | —             | 30/min               |
| `GET /v1/showrooms`                                                                                               | public               | —                                    | —             | global               |
| `GET /v1/showrooms/:showroomId`                                                                                   | public               | —                                    | —             | global               |
| `GET /v1/showroom-offers/:offerId` (can an alert's quote still be had)                                            | public               | —                                    | —             | global               |
| `GET /v1/coverage` (where we have prices, for which cars)                                                         | public               | —                                    | —             | global               |
| `POST /v1/nearest-pincode` (the pincode we cover closest to a point; nothing kept)                                | public               | —                                    | —             | 20/min               |
| `GET /v1/budget-matches`                                                                                          | public               | —                                    | —             | 30/min               |
| `POST /v1/loan-estimates`, `POST /v1/ownership-estimates` (sums only; nothing kept)                               | public               | —                                    | —             | global               |
| `POST /v1/app-errors` (a page broke in a browser; not stored)                                                     | public               | —                                    | —             | 10/min               |
| `POST /v1/webhooks/brevo` (404 unless `BREVO_WEBHOOK_TOKEN` is set)                                               | the provider's token | —                                    | —             | 300/min              |
| `GET /v1/me`                                                                                                      | signed in            | `account:read-own`                   | —             | 60/min               |
| `GET /v1/me/data` (a copy of everything held about me)                                                            | signed in            | `account:read-own` (own rows only)   | —             | 5/min                |
| `DELETE /v1/me` (close my account: soft delete + lock sign-in)                                                    | signed in            | `account:delete-own` (own rows only) | —             | 3/min                |
| `POST /v1/enquiries` (consent required)                                                                           | signed in            | `enquiries:create`                   | —             | 10/min               |
| `GET /v1/enquiries` (own only, with showroom and car names)                                                       | signed in            | `enquiries:read-own` (own rows only) | —             | global               |
| `PUT /v1/price-checks`, `GET`, `DELETE`                                                                           | signed in            | `price-checks:own` (own rows only)   | —             | PUT 60/min           |
| `GET /v1/notifications`, `POST /v1/notifications/read`                                                            | signed in            | `notifications:own` (own rows only)  | —             | POST 60/min          |
| `GET /v1/me/notification-preferences`, `PUT`                                                                      | signed in            | `notifications:own`                  | —             | PUT 60/min           |
| `POST /v1/saved-quotes`, `GET`, `GET …/:quoteId`, `POST …/versions`, `DELETE`                                     | signed in            | `saved-quotes:own` (own rows only)   | —             | POST 30/min          |
| `POST /v1/quote-comparisons` (2 to 4 own versions)                                                                | signed in            | `saved-quotes:own` (own rows only)   | —             | global               |
| `GET /v1/wishlist`, `GET …/:variantId`, `PUT`, `DELETE`                                                           | signed in            | `wishlist:own` (own rows only)       | —             | PUT 60/min           |
| `POST /v1/price-reports`, `GET` (own reports and our answers)                                                     | signed in            | `price-reports:own` (own rows only)  | —             | POST 10/min          |
| `GET /v1/admin/ex-showroom-prices`, `POST`, `POST …/:priceId/correct`, `…/withdraw`                               | staff                | `prices:publish`                     | yes           | writes 10/min        |
| `GET /v1/admin/showroom-offers`, `POST`, `POST …/:offerId/correct`, `…/withdraw`                                  | staff                | `offers:publish`                     | yes           | writes 10/min        |
| `GET /v1/admin/showroom-offers/:offerId/reviews`, `POST` (approve or reject; the evidence)                        | staff                | `offers:review`                      | yes           | writes 10/min        |
| `GET /v1/admin/price-reports`, `PATCH …/:reportId` (what is wrong, not who said so)                               | staff                | `price-reports:manage`               | yes           | PATCH 60/min         |
| `POST /v1/admin/imports/showroom-offers` (up to 100 quotes, 512 KB)                                               | staff                | `offers:publish`                     | yes           | 10/min               |
| `POST /v1/admin/imports/ex-showroom-prices` (up to 200 rows)                                                      | staff                | `prices:publish`                     | yes           | 10/min               |
| `POST /v1/admin/imports/cars`, `…/showrooms`, `…/pincodes` (up to 200 rows)                                       | staff                | `catalogue:manage`                   | yes           | 30/min               |
| `GET /v1/admin/showrooms`, `POST`, `PUT …/:showroomId`                                                            | staff                | `catalogue:manage`                   | yes           | writes 30/min        |
| `POST /v1/admin/showrooms/:showroomId/email-check`, `…/email-check/confirm`, `…/whatsapp-check` (is this theirs?) | staff                | `showroom-contacts:confirm` (admin)  | yes           | 10/min               |
| `GET /v1/admin/variants`, `POST`, `PUT …/:variantId`                                                              | staff                | `catalogue:manage`                   | yes           | writes 30/min        |
| `GET /v1/admin/areas`, `POST /v1/admin/rtos`, `POST /v1/admin/pincodes`, `PUT …/:pincode`                         | staff                | `catalogue:manage`                   | yes           | writes 30/min        |
| `GET /v1/admin/enquiries`, `GET …/:enquiryId`, `PATCH`, `POST …/:enquiryId/notes`                                 | staff                | `enquiries:manage`                   | yes           | writes 60/min        |
| `POST /v1/admin/enquiries/:enquiryId/contact` (the buyer's number; logged)                                        | staff                | `enquiries:manage`                   | yes           | 60/min               |
| `POST /v1/admin/enquiries/:enquiryId/whatsapp-message` (written to the showroom; logged)                          | staff                | `enquiries:manage`                   | yes           | 60/min               |
| `GET /v1/admin/tax-rules`, `POST`, `POST …/:id/preview`, `…/replace`, `…/review`, `…/undo`                        | staff                | `rules:manage`                       | yes           | writes 20/min        |
| `POST /v1/admin/states`                                                                                           | staff                | `rules:manage`                       | yes           | 20/min               |
| `POST /v1/admin/insurance-bands`, `…/:id/undo`                                                                    | staff                | `rules:manage`                       | yes           | 20/min               |
| `GET /v1/admin/team`, `POST`, `PUT …/:userId`                                                                     | staff                | `team:manage`                        | yes           | writes 20/min        |
| `GET /v1/admin/overview`                                                                                          | staff                | `overview:read`                      | yes           | global               |
| `GET /v1/admin/activity`                                                                                          | staff                | `activity:read`                      | yes           | global               |

"Global" is `RATE_LIMIT_PER_MINUTE`. Every limit counts **each signed-in buyer separately**, by
the user id in their verified token; someone not signed in is counted by IP address. On top,
one IP address may make `RATE_LIMIT_PER_IP_PER_MINUTE` requests in total (flood protection; high,
because mobile networks put many buyers behind one address). Limits are per process (see
[design-review.md](design-review.md)).

## Roles and permissions

Routes ask for a **permission**; roles are bundles of permissions
(`backend/src/shared/auth/permissions.ts`):

| Role                           | Permissions                                                                                                                                                                          |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `user` (every signed-in buyer) | `account:read-own`, `account:delete-own`, `enquiries:create`, `enquiries:read-own`, `price-checks:own`, `notifications:own`, `saved-quotes:own`, `wishlist:own`, `price-reports:own` |
| `editor`                       | the buyer's, `prices:publish`, `offers:publish`, `catalogue:manage`, `price-reports:manage`, `overview:read`. No buyer details                                                       |
| `support`                      | the buyer's, `enquiries:manage`, `overview:read`. Changes no prices                                                                                                                  |
| `admin`                        | all of the above, `offers:review`, `showroom-contacts:confirm`, `rules:manage`, `team:manage`, `activity:read`                                                                       |

- A user's role is Clerk **public metadata** `{ "role": "admin" }`, which only the server or
  the Clerk dashboard can set. Anything else, or nothing, is `user`. Admins set it on the Team
  page (`/v1/admin/team`); nobody can change their own, so an admin can't lock everyone out.
  A new role works once the person's token refreshes, within a minute.
- Another role (say a dealer who may publish only their own showroom's offers) is a new line in
  `ROLE_PERMISSIONS` plus, if needed, a new permission. No route changes.
- Nobody approves a quote they entered, admins included (`SECOND_PERSON`). Approving also needs `offers:review`, which
  only admins have. An admin can do both; the activity log shows when one person did.
- **Evidence** for a quote (`offer_reviews.evidence_ref`) is returned by the reviews endpoint only.
  It isn't in the quote list, the activity log, a data export or anything buyers get.
- Buyers' phone numbers are masked in the inbox. Showing one is a request of its own, and the
  activity log keeps who asked.
- "Own" permissions are enforced in the service and SQL too (`WHERE user_id = $1`).
- `GET /v1/me` returns the session's `permissions` from this same table; the app shows only
  what they allow (see `docs/frontend-guide.md`, "Permissions in the UI"), so the UI and the
  API cannot disagree.

## In the browser

- No tokens in localStorage or sessionStorage: Clerk keeps the session in httpOnly cookies and
  the API token is fetched per request and held in memory.
- What the app does store (price checks, the current quote) is keyed to the signed-in user and
  wiped on sign-out or when a different user signs in (`client/src/lib/user-storage.ts`).
- Contact details are never stored in the browser; they go to `POST /v1/enquiries` only.

## Soft delete only

Nothing is ever removed from the database. A delete sets `deleted_at`, and every read ignores
rows that have one (partial indexes keep this fast). `test/shared/database/no-hard-delete.test.ts` fails the
build if `DELETE FROM` or `TRUNCATE` appears in the API's code, and a Postgres test fails if a
table with a `user_id` has no `deleted_at`. Showrooms are hidden with `is_active`; quotes and
prices are versioned by date, never removed. The test first checks that it really reads the production
code and that a forbidden statement fails. (The app still wipes its own browser storage on
sign-out: that protects a shared computer and deletes nothing on the server.)

## Personal data (DPDP)

- **Consent:** `POST /v1/enquiries` needs `consent: true` (the buyer ticks a box naming the
  showroom); the time is stored as `consented_at`, and the admin inbox won't pass on an
  enquiry without it.
- **Passing it on:** the buyer's name, number and message go to the showroom they chose, and nowhere
  else: by hand from the inbox (WhatsApp, logged), or by email when
  `SHOWROOM_ENQUIRY_EMAILS` is on and the showroom has confirmed its address (a code sent there, which
  it reads out on the phone; valid a day, five tries, stored as a hash).
  Only an admin can do that, and not one who typed the address, and any change of the address ends
  it, also when it is changed back. That is the only email with a buyer's details in it, and never in its
  subject.
- **Broken pages:** the app reports the kind of error, which of our pages, and places in our own code.
  No text of the error: it can quote a buyer's name, and no filter finds every one. The API drops
  anything that hasn't the exact form (`app-errors/dto`).
- **What buyers are told:** `client/src/features/legal`. Change it when what we store or send changes.
- **By hand** too: the inbox gives staff a showroom's WhatsApp number or email address only once it is
  confirmed. For WhatsApp that is an admin's word, not a proof: we can't send there ourselves, so the
  admin states how they checked the number, and that is kept with their id. (The phone number isn't
  checked.)
- **At the click**, not from an open page: "Send on WhatsApp" has the API write the message, which looks
  again at consent, the enquiry's status and the showroom's confirmed number. After that it is in
  WhatsApp, and a person sends it: a number that changes in between can't be stopped.
- **Someone else's saved quote** is "not found", like one that never was, whatever the link says.
- **A price report** shows staff the amounts and the buyer's words, not who they are. The form asks
  for no document and no contact details, and says so.
- **A showroom's quote that buyers have never seen** (waiting for approval, turned down before it started, not started, already too old, or of a showroom closed all the while) is "not found" in a
  price report, like an id that doesn't exist: otherwise the report would name its showroom. An enquiry
  that mentions one is refused too. One that was shown and has ended since can still be reported.
- **Location:** asked for only when a buyer presses "Use my location", rounded to about a kilometre in the browser, sent in
  a body (never in an address, which logs could keep), and not stored.
- **The map** loads its tiles from OpenStreetMap, the only other site the app's pages fetch pictures from besides Clerk, and
  only once a buyer opens it. OpenStreetMap then sees their IP address and the area.
- **Access:** `GET /v1/me/data` returns every row held about the caller.
- **Closing an account:** `DELETE /v1/me`, in one transaction, sets `deleted_at` on every row
  of the person, blanks their name, phone and messages, and unlinks records they entered as
  an admin, and marks the account closed (`accounts.deleted_at`); then their Clerk sign-in is
  locked (banned), never deleted. Idempotent. A sign-in token stays valid for up to a minute,
  so access control refuses a closed account's tokens on every route (403 "This account is
  closed."), except closing again.
- **While two versions run** (a release), the older API doesn't know the newest tables, so an account
  closed through it could stay named there. The newer one finishes those accounts when it starts and
  once a day (`finishClosedAccounts`).
- **Requests already on their way:** closing locks the person's `accounts` row first, and every
  write of personal data (`shared/database/open-account.ts`) locks it too. A write commits before
  the account closes, and is swept with the rest, or finds it closed and saves nothing.
- **One list:** `PERSONAL_DATA_TABLES` (`features/account/repositories/personal-data.pg-repository.ts`)
  names every table with a `user_id`; `AUTHORED_TABLES` every table with a `created_by` (prices
  and showroom quotes an admin entered). Closing an account soft-deletes the first (and
  blanks identifying columns) and keeps the second but sets `created_by` to `erased`; the
  export includes both (live rows only). A Postgres test fails if a table
  with either column isn't listed.
- **Reviewers:** `REVIEWED_TABLES` does the same for `reviewer_id` and `reviewed_by`: kept, set to
  `erased` when the account closes.
- **Logs** hold no contact details: request addresses are written without their query (staff
  search enquiries by name and number), and Postgres's copy of a refused row is left out of errors
  (`shared/logging/logger.ts`, tested in `test/shared/logging/`).
- Notification links are in-app paths only (database `CHECK`, and `inAppPath` in the app).

## How a request is checked

```mermaid
flowchart LR
  R([request]) --> I{"from another site?<br/>Sec-Fetch-Site / Origin"}
  I -- "cross-site, origin not allowed" --> X403a[403]
  I -- ok --> L{"IP address over<br/>its total?"}
  L -- over --> X429[429]
  L -- ok --> A{"route access"}
  A -- public --> B{"caller over<br/>their limit?"}
  B -- over --> X429
  B -- ok --> C[controller]
  A -- permission --> N{"admin network?<br/>ADMIN_ALLOWED_CIDRS"}
  N -- outside --> X403b[403]
  N -- ok --> S{"valid session?"}
  S -- no --> X401[401]
  S -- yes --> P{"role grants<br/>permission?"}
  P -- no --> X403c[403]
  P -- yes --> B
```

## Keeping other sites out

| Threat                                                                        | What stops it                                                                                                     | Where                                         |
| ----------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| Another site's page **reads** our API (fetch from evil.example)               | CORS allow-list: other origins get no `Access-Control-Allow-Origin`, so the browser hides the response            | `shared/plugins/security.ts`                  |
| Another site's page **triggers** our API (fetch, `<img>`, `<script>`, a link) | Fetch Metadata: `Sec-Fetch-Site: cross-site` from an origin not on the list → 403 before any work                 | `isolateFromOtherSites`                       |
| Another site **embeds** our responses or files                                | `Cross-Origin-Resource-Policy` (API: same-site; app: same-origin)                                                 | helmet, `next.config.ts`                      |
| Another site **frames** the app or the API (clickjacking)                     | `X-Frame-Options: DENY` and CSP `frame-ancestors 'none'` on both                                                  | helmet, `src/config/csp.ts`                   |
| Cross-site request forgery                                                    | Bearer tokens (never cookies) for the API; writes from unlisted origins → 403; writes are JSON-only (forms → 415) | `isolateFromOtherSites`, content-type parsers |
| A stolen admin session                                                        | Admin routes only from `ADMIN_ALLOWED_CIDRS`; admin pages also checked on the server (`proxy.ts`)                 | access control, `client/src/proxy.ts`         |
| Scripts injected into the app                                                 | React escaping, no raw-HTML sinks, CSP                                                                            | `src/config/csp.ts`                           |
| SQL injection                                                                 | Parameterised queries; ESLint rule against `${}` / `+` in SQL                                                     | repositories, `eslint.config.js`              |

Non-browser callers (servers, scripts, `curl`) send no Fetch Metadata and are judged by their
token and the rate limits. A determined scraper can still read public prices from a server;
the rate limits keep that slow, and nothing private is public.

## Configuration

| Variable                       | Purpose                                                                                      |
| ------------------------------ | -------------------------------------------------------------------------------------------- |
| `CORS_ALLOWED_ORIGINS`         | The app's origin(s): the only sites allowed to call the API from a browser                   |
| `ADMIN_ALLOWED_CIDRS`          | Optional office/VPN ranges for admin endpoints (validated at boot)                           |
| `TRUSTED_PROXY_HOPS`           | How many proxies to trust for the client IP (rate limits and the admin network depend on it) |
| `RATE_LIMIT_PER_MINUTE`        | Requests per minute for each signed-in buyer, or each IP address when not signed in          |
| `RATE_LIMIT_PER_IP_PER_MINUTE` | Requests per minute from one IP address in total                                             |
| `METRICS_TOKEN`                | Turns `GET /metrics` on, and is the only thing that opens it                                 |
| `CLERK_AUTHORIZED_PARTIES`     | Origins whose session tokens the API accepts                                                 |
