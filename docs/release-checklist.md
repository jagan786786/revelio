# Release checklist

What has to be true before real buyers use FairQuote, and what was measured. The pilot is
**Hyderabad only**, and only the cars and pincodes whose inputs someone has checked; everything
else stays searchable and says that we don't cover it, without an amount.

## Order of a release

1. **Back up**, and restore that backup: `npm run db:backup`, `npm run db:verify-restore`
   ([operations.md](operations.md#backups)).
2. **Migrate**: `npm run db:migrate`. It also loads the pincodes of ten states. A database that ever had the
   old demo cars also needs `npm run db:retire-demo`, once.
3. **API** (every process), then **app** ([operations.md](operations.md#releasing-with-more-than-one-api-process)). The app's build needs `NEXT_PUBLIC_FAIRQUOTE_API_URL`; without it the
   build stops. Between the two, buyers' pages keep working; admins can't add tax rules or confirm
   price files until they reload the new app.
   Then `npm run smoke:test -- <the API's address>`: it reads only, and ends with an error if something is
   wrong. Do all of this on **staging** first (its own database and Clerk instance), then for real.
4. **Set** what the API needs. In production it doesn't start without its keys, addresses,
   `METRICS_TOKEN`, `ON_CALL_EMAILS`, `TRUSTED_PROXY_HOPS` and `ENQUIRY_KEEP_DAYS`, and says which one is
   missing ([data-retention.md](data-retention.md) for the last). Then run `npm run alerts:test` and see
   it arrive.
   Then `npm run db:coverage`: every car, RTO, buyer and payment has a price today and on each day of the
   next 90 (the ninetieth included) on which a rule or price changes, and each rule was checked by a person. It lists what is
   missing and what ends soon.
5. **Review**: after migration 0014 no showroom quote is shown to buyers until a reviewer has
   approved it. Admin home → "Quotes to review".
6. **Two people**: an editor and an admin, or two admins, or `SECOND_PERSON=off` for now
   ([operations.md](operations.md#two-people)). Confirm the showrooms' WhatsApp numbers.
7. **Privacy policy and terms**: a lawyer reads `client/src/features/legal`, then set the four
   `NEXT_PUBLIC_BUSINESS_*` and `NEXT_PUBLIC_GRIEVANCE_*` values and build the app. Until then the pages
   and their links don't exist. Don't open to buyers without them: the app collects names and numbers.

8. **Price trends**: check the city of each RTO on Areas, and add what the insurance covers to the quotes you have. The page
   may stay empty for months: it needs five dealers.

**Going back**: start the previous API and app; the database stays as it is. The previous API knows
nothing of reviews and shows every current quote, approved or not, so withdraw the doubtful ones
first. It also takes every quote for a first-car one: withdraw second-car and company quotes too. Metrics, reviews and alerts
to the on-call owner stop until the next attempt.

## Requirements

"Automated" is checked by CI on every change. "By hand" can only be done with real data and real
accounts.

| Req                   | Automated                                                                                                                                                                                                      | By hand, before opening                                                                                                                         |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| **FQ-001** Catalogue  | A car needs an id, brand, model, name, fuel and gearbox, in the API and the database. Uploading one again updates it (`catalogue/routes/imports`)                                                              | Check and upload `backend/data/pilot-hyderabad`                                                                                                 |
| **FQ-002** Evidence   | Approving needs an evidence reference; only reviewers read it; buyers see where a quote came from and its date (`showrooms/routes/offer-review`)                                                               | Collect the proformas, keep them somewhere private, review each quote                                                                           |
| **FQ-003** Rules      | A price isn't published, and a rule isn't ended, when some buyer would be left without a rule or with two (`tax-rules/routes/state`, `rule`)                                                                   | Compare every rule with the authority's own text: Tax and insurance → Check. Migration 0017 names the order or Act for all but the number plate |
| **FQ-004** Freshness  | Quotes are flagged after `QUOTE_OLD_AFTER_DAYS` (15) and hidden after `QUOTE_HIDDEN_AFTER_DAYS` (45) from comparisons and alerts; the SQL and the engine are compared case by case (`showrooms/repositories`)  | Decide whether 15 and 45 days are right for the pilot                                                                                           |
| **FQ-005** Live data  | A production build without the API's address is refused; outages offer a retry; empty answers say what we cover; no sample amount in live mode (`client/test/config/api-url`, `features/compare/live-compare`) | —                                                                                                                                               |
| **FQ-006** Accuracy   | Every line and total for cash, loan, first car, second car and company, and both sides of every price limit, against sums done by hand (`fair-price/routes/reconciliation`)                                    | Compare at least one real, paid invoice of each kind. The sums prove the arithmetic; only an invoice proves the rules                           |
| **FQ-007** Monitoring | Errors, latency, pool wait, failed jobs and the oldest pending notification in `GET /metrics`; alerts to the on-call owner (`shared/monitoring`, `health/routes/metrics`)                                      | `npm run alerts:test`; an uptime check on `/readyz` from outside                                                                                |
| **FQ-008** Recovery   | A backup restored into an empty database holds the same rows, price history and known prices; a changed copy is noticed (`ops/backup`; skipped only on machines without `pg_dump`)                             | The same with a backup of the real database, every month                                                                                        |

Test paths are under `backend/test/features/` unless they say otherwise.

## Measured on 24 December 2026

In a two-core sandbox with Postgres 16 and the load generator on the same machine, against the
built API (`NODE_ENV=production`, one process, `DATABASE_POOL_MAX=10`). Run it again on the real
hosting: these numbers compare builds, they don't promise anything about yours.

**Load.** `npm run load:test -- <url> 20 30`: 20 clients, each asking again as soon as it has an
answer, for 30 seconds. 246 showrooms, 328 approved quotes, 4 cars, 6 pincodes. Half compare
showrooms, three in ten price a car, two in ten check a quote.

| Request           | Count | p50   | p95    | p99    |
| ----------------- | ----- | ----- | ------ | ------ |
| Compare showrooms | 4,433 | 94 ms | 128 ms | 152 ms |
| Fair price        | 2,519 | 40 ms | 61 ms  | 78 ms  |
| Quote check       | 1,679 | 40 ms | 62 ms  | 77 ms  |
| All               | 8,631 | 69 ms | 120 ms | 143 ms |

288 requests a second, none failed. A query waited 10 ms on average for a connection, so the pool
is what limits this one process.

**Database outage.** Postgres stopped without warning while the API ran:

| Moment       | What happened                                                                                                                       |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------- |
| Down         | `/healthz` 200, `/readyz` 503 `not_ready`, buyers' pages 500 within 2 ms (no hanging), `fairquote_db_up 0`                          |
| Within 1 min | `database_down` alert raised, once                                                                                                  |
| Back         | The next request worked; nothing was restarted                                                                                      |
| In the app   | "Prices didn’t load" with "Try again", which worked once the API answered. Checked in Chrome; no sample price appeared at any point |

**Restore.** A dump of that database (2,003 rows) restored into an empty one and compared: same
rows, same price history, same known prices.

**Rollback.** The build before this one (`965d7f7`) ran on the new schema: buyers' endpoints
answered, and all 101 of its own database tests passed with migration 0014 applied.
