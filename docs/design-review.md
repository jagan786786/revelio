# Backend design review: patterns and concurrency

A check of every backend file against the design patterns it uses and against how it behaves
with many requests at once, many processes, and failures. Reviewed December 2026; every fix
below keeps the API's behaviour the same and has a test.

Use the [checklist](#checklist-for-new-backend-code) at the end for any new code.

## How the backend runs

| Level              | What runs there                                                                                                 | What is shared                                                                                |
| ------------------ | --------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| **One request**    | `async` code: route → controller → service → repository. Waits for Postgres or Clerk without blocking anything. | —                                                                                             |
| **One process**    | One JavaScript thread (Node's event loop) runs every request in turn, switching whenever one waits.             | The singletons (`Database` pool, `Clerk`), the reference-data cache, the rate-limit counters. |
| **Many processes** | Replicas (pods, containers). Each has its own copy of everything above.                                         | Only Postgres (and Clerk).                                                                    |

What follows from this:

- **No locks are needed in JavaScript.** Two pieces of synchronous code never run at the same time
  in one process, so `Database.connect()` or a cache check-then-set can't race. Races can only
  happen _across an `await`_, or _between processes_, and both meet in Postgres, so Postgres is
  where we prevent them (row locks, constraints, transactions).
- **No worker threads.** Pricing is a few dozen integer additions: microseconds. Worker threads
  help only with heavy CPU work (image processing, hashing passwords), which this API doesn't do.
  To use more cores, run more processes.
- **Per-process state multiplies.** N replicas means N pools (N × `DATABASE_POOL_MAX`
  connections), N caches, and N rate-limit counters.

Measured on this sandbox (2 cores, load generator on the same machine), two server processes
with `DATABASE_POOL_MAX=5`, 4,000 `GET /v1/fair-price` requests, 50 at a time:

| Cache | OK    | Requests/s | p50   | p99    | Peak DB connections |
| ----- | ----- | ---------- | ----- | ------ | ------------------- |
| off   | 4,000 | 641        | 75 ms | 159 ms | 10                  |
| 60 s  | 4,000 | 1,258      | 36 ms | 93 ms  | 10                  |

## Patterns in the code

| Pattern                                     | Where                                                                                                       | Why                                                                                                                                           |
| ------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| **Layered architecture**                    | `routes/ → controllers/ → services/ → repositories/`                                                        | Each layer has one job; see [architecture.md](architecture.md)                                                                                |
| **Composition root + dependency injection** | `container.ts` builds everything; classes take what they need in the constructor                            | Swap Postgres for a fake in tests, Clerk for Firebase later, without touching the classes                                                     |
| **Singleton**                               | `Database` (`shared/database/database.ts`), `Clerk` (`shared/auth/clerk.ts`)                                | One pool and one Clerk connection per process. Created only in `container.ts`; private constructor; refuses a second, different configuration |
| **Repository**                              | `FairPriceRepository` interface + `PostgresFairPriceRepository`                                             | The service never sees SQL                                                                                                                    |
| **Decorator**                               | `CachedFairPriceRepository` wraps the Postgres repository                                                   | Adds caching with the same interface; the service can't tell                                                                                  |
| **Strategy**                                | `TokenVerifier` interface; `ClerkTokenVerifier` is one strategy, tests use another                          | Change the auth provider by writing one class                                                                                                 |
| **Strategy (quote audit)**                  | One rule per line kind in `features/quote-audit/engine`                                                     | A new kind of charge is one new rule, not another `if` branch                                                                                 |
| **Ports and adapters**                      | `FairPriceSource` (quote-audit) is met by the fair-price service, wired in `container.ts`                   | A feature uses another's capability without importing it                                                                                      |
| **Strategy (showrooms)**                    | Reason rules in `showrooms/engine/offer-evaluator.ts`; ranking comparators in `showrooms/engine/ranking.ts` | A new reason or a new sort is one function                                                                                                    |
| **Dependency inversion**                    | Controllers depend on `ShowroomUseCases`, not the generic `ShowroomService<Fair>` class                     | Swap or fake the implementation; generics don't leak into HTTP code                                                                           |
| **Observer**                                | `EnquiryNotifier` (today `LoggingEnquiryNotifier`, ids only)                                                | Forwarding enquiries by email/SMS/dealer portal is a new class; a failing notifier never loses an enquiry                                     |
| **Idempotency key**                         | `POST /v1/enquiries` + `UNIQUE (user_id, idempotency_key)` + `ON CONFLICT DO NOTHING`                       | A double click or retry makes one enquiry, even across processes (tested with two pools)                                                      |
| **Unit of Work**                            | `withTransaction()` (`shared/database/transaction.ts`)                                                      | Several writes commit or roll back together, on one connection                                                                                |
| **Data Transfer Object + Mapper**           | `dto/*.request.ts` (in), `dto/*.response.ts` (out)                                                          | The JSON shape is decided in one place, separate from domain models                                                                           |
| **Chain of Responsibility**                 | Fastify hooks and `preHandler` guards (`requireUser`, `requireRole`)                                        | Each step can stop the request (401, 403, 429) before the controller                                                                          |
| **Factory**                                 | `createPool()`, `createContainer()`, `httpErrors.*`                                                         | One place creates each kind of object with the right settings                                                                                 |
| **Plugin / Module**                         | `defineFeature()` per feature; `features` list in `routes.ts`                                               | Adding a feature never edits another                                                                                                          |
| **Transactional outbox**                    | `shared/outbox/`: `addToOutbox()` + `OutboxDispatcher`                                                      | An event is saved with its change and retried until delivered, so a notification can't be lost                                                |
| **Pure function**                           | `engine/pricing-engine.ts`                                                                                  | Same input, same output; tested exhaustively without a database                                                                               |

## Findings and fixes

### 1. Two simultaneous price publishes gave a false "retry" error (bug, fixed)

**Where:** `PostgresFairPriceRepository.publishExShowroomPrice`.

**What happened:** it locked the _open_ price row with `SELECT … FOR UPDATE`. Publisher B waited
for publisher A's lock. When A committed, A had closed that row, so Postgres re-checked B's
`WHERE upper_inf(valid_during)` and B found **no open row at all**. B then inserted its own
open-ended price, which collided with A's new one and came back as "Another price was published
at the same time. Retry." Reproduced with two pools (two processes) before the fix.

**Fix:** lock the variant row first (`SELECT … FROM variants … FOR NO KEY UPDATE`). B now starts
only after A has committed, reads A's new price, and is accepted or refused on the dates, the
same as if the two requests had come a second apart. `NO KEY UPDATE` doesn't block foreign-key
checks on that variant, so nothing else waits.

**Test:** `handles publishes from two processes in order…`, 10 rounds of simultaneous publishes
from two pools. It failed before the fix and passes after, across 5 repeated runs.

### 2. A failed `ROLLBACK` put a broken connection back in the pool (bug, fixed)

**Where:** the transaction code, copied in the repository and the migrator.

**What happened:** if the connection broke mid-transaction, `ROLLBACK` threw. That error replaced
the real one, and `client.release()` returned the dead connection to the pool for the next
request.

**Fix:** one shared `withTransaction()` / `inTransaction()`. A failed ROLLBACK marks the
connection; it is released with an error, which tells `pg` to destroy it; the caller gets the
original error.

**Test:** `test/shared/database/transaction.test.ts` covers the commit, rollback and broken-rollback paths.

### 3. A failed unlock could leak the migration lock into the pool (bug, fixed)

**Where:** `migrate()`.

**What happened:** the advisory lock belongs to the connection's session. If `pg_advisory_unlock`
failed, the error was swallowed and the connection, still holding the lock, went back to the pool.

**Fix:** if unlocking fails, the connection is destroyed, which ends the session and frees the lock.

### 4. Pool size was fixed at 10 per process (multi-process, fixed)

With 15 replicas that is 150 connections, more than Postgres's default `max_connections` of 100.
**Fix:** `DATABASE_POOL_MAX` (default 10). Keep `replicas × DATABASE_POOL_MAX` under
`max_connections`, with room to spare. The load test confirmed the limit holds (10 = 2 × 5).

### 5. Four of five queries per price request re-read data that only changes on deploy (optimisation, fixed)

**Fix:** `CachedFairPriceRepository` (Decorator) caches the pincodes for `FAIR_PRICE_CACHE_TTL_SECONDS` (default 60; 0 = off). It never caches prices, cars, tax
rules or insurance ranges, which admins change through the API, so "change, then price" is correct on
every process at once.
`TtlCache` loads each key once even when 100 requests ask together (single flight), doesn't cache
failures, caps its size, and freezes values so one request can't change another's data. Result, measured when
it also held cars, rules and insurance: about 2× throughput and half the latency (table above). Tests show identical answers with and
without the cache, on fakes and on real Postgres.

### 6. Smaller fixes

| Finding                                                                                                                                                                | Fix                                                                                           |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `Database.connect()` compared only the URL, `Clerk.init()` only the secret key, so a second call with a different pool size or authorized origins was silently ignored | Both compare all settings and throw on a mismatch                                             |
| The service and the controller each had their own default clock, so "today" could differ                                                                               | `container.ts` injects one `systemClock` into both                                            |
| `uncaughtException` wasn't handled, so a crash printed a bare stack with no context                                                                                    | Logged as fatal, pool closed, exit 1 (no graceful drain: state is unknown)                    |
| Migrator comment pointed at the old `shared/db/` path                                                                                                                  | Updated                                                                                       |
| The Clerk comment claimed JWKS caching "per client"                                                                                                                    | Corrected; recommends `CLERK_JWT_KEY` in production so verifying needs no network call at all |

### 7. Seven problems from the second review (December 2026, fixed)

| Problem                                                                                                                       | Fix                                                                                                                            |
| ----------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| The admin inbox returned the newest 200 enquiries and nothing said there were more, so the buyers waiting longest were hidden | Pages of 50 with `nextAfter` / `?after=`; "Load older enquiries" in the app. Keyset paging, so new arrivals never shift a page |
| The 5 s statement limit also applied to migrations and to waiting for another deploy                                          | `migrate()` lifts it for its own session: no limit on the work, 5 s on table locks, 10 min on waiting for another deploy       |
| A refused catalogue save (409, 404) committed the brand or model it had just created                                          | `withTransaction(pool, work, keep)`: a result `keep` turns down is rolled back                                                 |
| A new car was missing from `/v1/variants` for up to 60 s (server cache) plus 5 min (`Cache-Control`)                          | The list and "no such car" are no longer cached; a car that was found still is                                                 |
| Rate limits counted by IP, so buyers on one mobile network used up each other's                                               | Counted per verified user id; a separate, higher limit per IP stops floods                                                     |
| A data export ran 7 queries at once, most of the pool                                                                         | One connection, one table after another, in a read-only snapshot                                                               |
| A notification that failed to save was only logged                                                                            | Transactional outbox: stored with the change, retried after 30 s, 1 min, 2 min … 1 h, up to 20 times                           |

Tests (under `backend/test/`): `features/notifications/services/delivery.integration.test.ts`, `http/rate-limit.test.ts` (rate limiting), `shared/outbox/outbox-dispatcher.test.ts`.

### Known limits (deliberate, documented)

- **Rate limits are per process** unless `REDIS_URL` is set (section 19).
- **Undeliverable events stay stored.** After 20 failed tries (about 15 hours) an outbox event is left
  for a person: `SELECT * FROM outbox_events WHERE delivered_at IS NULL AND attempts >= 20`.
- **Caches are per process.** After running the seed without a deploy, each process may serve old
  reference data for up to the TTL. Prices are never cached.
- **JWKS on cold start.** Without `CLERK_JWT_KEY`, the first requests after start fetch Clerk's keys.
  Set the key in production.

### 8. The admin tools (December 2026)

| Decision                                                                                       | Why                                                                                                                 |
| ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| A wrong price, quote or tax rule is withdrawn or replaced by a new version, never edited       | Buyers may have seen it; the history has to say what they saw                                                       |
| Withdrawing the latest version reopens the one before it                                       | A car is never left without a price because of a typo                                                               |
| An amount more than 15% from what is expected needs a second yes (`422 unusual_amount`)        | Catches a missing zero without blocking a real change. A correction is compared with the price before the wrong one |
| Every change writes `admin_activity` in its own transaction                                    | The log can't miss a change, and can't hold one that failed. It never holds buyers' details                         |
| `PUT /v1/admin/showrooms/:id` takes the `version` the edit started from (`409` if it moved on) | Two people editing one showroom can't silently undo each other                                                      |
| A CSV import saves all rows or none                                                            | A half-saved file can't be uploaded again without duplicates                                                        |
| The new-enquiry email goes through the outbox and holds no buyer details                       | Survives a mail outage; personal data stays behind sign-in                                                          |
| Staff roles stay in Clerk, not a table of ours                                                 | One source of truth. Listing reads all accounts, so past 10,000 accounts add a staff table                          |
| A second car is its own kind of buyer (`individual_additional`), not a flag                    | Rules, saved checks and audits already carry the kind of buyer, so nothing else had to change                       |
| Two tax rules that could fit one buyer are refused when saved (`409 rule_overlap`)             | The engine refuses to guess between them, so buyers would get an error instead of a price                           |
| What is odd about a price is decided in one place (`price-policy.ts`), with the car locked     | Checked before the lock, two prices could each look normal next to a price neither of them follows                  |
| A migration that replaces reference data stops if an admin has changed it (0013)               | Which rate is right is the admin's to say, not the migration's                                                      |
| A stored status event is dropped if the enquiry has moved on                                   | A retry after "closed" would tell the buyer to expect a call                                                        |
| Every row of a check-only import is really written, then rolled back                           | A check reports exactly what saving would do                                                                        |
| Buyers' email addresses are read from Clerk when needed, never stored                          | One place to change or remove them                                                                                  |

### 9. One answer on every screen (December 2026)

| Decision                                                                                             | Why                                                                                     |
| ---------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| "Lowest price" is what the buyer pays, among complete quotes; value after extras is a separate badge | A quote that leaves out road tax always looks cheapest, and extras aren't money in hand |
| The API decides badges and overcharges; the app shows them                                           | Two copies of a rule drift apart                                                        |
| Anywhere in the insurance range is fair; only what is over its high end (and ₹500) is flagged        | The range is what we say is fair. The low end is shown as what to aim for               |
| An audit returns the whole fair price it used                                                        | If a price changes while the page is open, no screen mixes the old range with new lines |
| The list is cut to 50 after complete quotes are put first                                            | Otherwise 50 partial quotes could hide the one real price                               |
| A quote's alert waits for the day the quote starts, and is checked again before it is sent           | The page it opens must show the quote                                                   |
| A role change is logged before Clerk is asked, and closed after (see 10)                             | The two can't be saved together. An unfinished entry is visible; a missing one isn't    |
| "Save anyway" sends back the warning it answers                                                      | A yes to one comparison isn't a yes to another                                          |
| A purchase (car, pincode, buyer, payment) travels whole, in the link or from the latest check        | Part of one gives a right answer to the wrong question                                  |

### 10. Ready for a pilot (December 2026)

| Decision                                                                                                                  | Why                                                                                                                                                                          |
| ------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Buyers see a quote only after a reviewer has approved that version (`offer_reviews`)                                      | Whoever types a quote can't be the one who vouches for it, admins included (`SECOND_PERSON`). Quotes from before 0014 wait too: nobody had checked them                      |
| A corrected quote is a new version with no decision; the old one keeps its own                                            | An approval was of other amounts                                                                                                                                             |
| A decision names the version it was made on (`409 offer_changed` if it moved on)                                          | Two reviewers, or a correction meanwhile, can't turn a yes to one thing into a yes to another                                                                                |
| Alerts are stored when a quote is approved, with the decision and the log entry                                           | An alert must never lead to a hidden quote. All three commit or none                                                                                                         |
| "May buyers see it" is one SQL fragment and one pure function, compared by a test over every case                         | The search needs SQL, the admin page needs the reason                                                                                                                        |
| Imported prices are approved row by row; an approval fits one row, amount and earlier price                               | A price published after the preview made another row odd, and the old "yes to all" covered it unseen                                                                         |
| A role change gets its log entry's id before Clerk is asked, and closes that entry                                        | With two admins changing one person, "the latest request" was someone else's. Clerk keeps the id, so an interrupted change is settled later as changed, failed or unresolved |
| A price isn't published when a buyer of that car would get no tax rule, or two; a rule isn't ended when that would follow | Better to refuse the admin than the buyer. An advisory lock makes prices and rules wait for each other                                                                       |
| The price range is worked out over every match, before the list is cut                                                    | The dearest complete quote is on the last page                                                                                                                               |
| Alerts and the Showrooms page share one radius, and the link carries the whole purchase and the quote                     | A buyer 23 km away was told about a quote the page then didn't list                                                                                                          |
| `/metrics` and the alert monitor are our own (about 250 lines), without a client library                                  | Six numbers. The names are Prometheus's format, so a real system can take over                                                                                               |
| A backup is dumped and described from one snapshot, then compared after restoring                                         | A row count taken a second later would differ for no reason, and people learn to ignore it                                                                                   |

### 11. Showroom prices for every kind of buyer (December 2026)

| Decision                                                                                                             | Why                                                                                       |
| -------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| A quote records who it was made for (`owner_type`), and a showroom can have one per kind of buyer at a time          | A proforma's road tax is right for one kind of buyer only                                 |
| Without a quote for the buyer, the first-car quote is used (else any), with the **difference** in fair charges added | Replacing the tax would hide what the showroom put on top of it                           |
| The sum is done twice, in SQL and in `buyer-adjustment.ts`, and a test compares them                                 | Ordering and cutting the list needs it before the limit; explaining it needs the lines    |
| Which quote a buyer sees is one SQL fragment (`quote-for-buyer.ts`), also used for alerts                            | An alert about a company quote would open a page that shows a first-car buyer another one |
| The price history uses today's difference for older quotes                                                           | It compares like with like. After a tax change, an old point can be off by the change     |

### 12. Passing enquiries on (December 2026)

| Decision                                                                                                             | Why                                                                                                                                                                    |
| -------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| With `SHOWROOM_ENQUIRY_EMAILS=on`, a new enquiry is emailed to its showroom and marked as passed on                  | Nobody has to be at the inbox. Off until the addresses have been checked: a wrong one would send a buyer's number to a stranger                                        |
| It hangs on the event stored with the enquiry                                                                        | A provider that is down for hours delays the email; it doesn't lose it                                                                                                 |
| An address the provider refuses goes to the team at once, with a note; other failures are retried                    | Trying a bad address for 15 hours helps nobody                                                                                                                         |
| "Send on WhatsApp" writes the message, and a person sends it and marks the enquiry                                   | We can't know that it was sent. Automatic WhatsApp needs a Meta business account                                                                                       |
| A returned email makes the enquiry new again, unless staff passed it on themselves since                             | The buyer is waiting whatever our status says. The report is found by a tag on the email, so nothing extra is stored                                                   |
| The enquiry's row is held while it is emailed (at most 4 s)                                                          | Staff passing it on, a buyer closing their account and a bounce report take turns with it. A lock is simpler than a "being sent" state that a crash would leave behind |
| A showroom confirms its address with a code, read out on the phone                                                   | An address that was only typed in could be anyone's, and gets buyers' numbers                                                                                          |
| Who typed a showroom's email address or WhatsApp number has a row for each change of it (`showroom_contact_entries`) | The log couldn't say who typed what in older showrooms, which could leave nobody to confirm them. Without a row, whoever saves the showroom next answers for it        |
| A WhatsApp number is confirmed by an admin's word, not by a code                                                     | We can't send there, and a code the admin sends is one the admin knows. Better a statement on record than a proof that isn't one                                       |
| "Send on WhatsApp" is written by the API at the click                                                                | The page can be hours old, and the number changed or no longer confirmed                                                                                               |
| Unconfirmed ones are held back by the API, not hidden by the page                                                    | Staff can't send a buyer's number to what they never see                                                                                                               |
| Brevo sends the email; its reports carry a token of ours                                                             | It doesn't sign them. The token is compared in constant time, and a report can only return an enquiry to the inbox                                                     |
| The mark that an email failed and the note about it are one write                                                    | A repeated event finds the mark and adds no second note                                                                                                                |
| Every record of a staff change locks its author's account (`recordActivity`)                                         | Closing an account sweeps the author's id from what is saved; a change still on its way would be missed                                                                |
| An enquiry given to the team stays theirs                                                                            | A retry after the address was confirmed would send it out while someone is on the phone about it                                                                       |
| A correction is always announced; each buyer who was told about the wrong version is left out                        | Whether "it was announced" isn't one answer: the alert may have reached some, or nobody                                                                                |
| The bounce is kept on the enquiry, not the showroom                                                                  | A full mailbox isn't a wrong address; the note asks a person to look                                                                                                   |

### 13. Broken pages (December 2026)

| Decision                                                     | Why                                                                                                                                                            |
| ------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The app reports to our own API, not to a service like Sentry | No other company gets our buyers' data, no key and no cost. If a stack trace isn't enough one day, `client/src/lib/report-error.ts` is the one place to change |
| Public, limited and never stored                             | The sign-in page can break too. A forged report costs a log line                                                                                               |
| No text of the error is sent or accepted                     | A filter for names doesn't exist. Kind, page and place in the code are enough to find it                                                                       |
| Alert on 5 in an hour, not in a minute                       | A pilot has too few buyers for a minute                                                                                                                        |

### 14. Saved quotes and what they are for (December 2026)

| Decision                                                                                                                                                                                                                                       | Why                                                                                                                                                                                                                            |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| A saved version keeps the dealer's lines **and** the audit of that day, and a trigger refuses any change to it                                                                                                                                 | Prices and rules move on. What the buyer saw, and went to the dealer with, must open the same                                                                                                                                  |
| A change is a new version made from the one the buyer started with (`409` if there is a newer one)                                                                                                                                             | Two devices can't silently overwrite each other                                                                                                                                                                                |
| Adding a version locks the quote alone, then reads its newest version                                                                                                                                                                          | Locking a join gave the second of two editors "not found": Postgres rechecks the row it waited for against the old join                                                                                                        |
| A charge the dealer left out is stored as missing, not as ₹0                                                                                                                                                                                   | A quote without insurance looks cheaper than it is                                                                                                                                                                             |
| Quotes with missing charges, past their end, or for another car, buyer, place or payment are shown but not ranked, with the reason                                                                                                             | "Lowest" must mean the same purchase                                                                                                                                                                                           |
| Discounts that need something from the buyer (exchange, corporate) are listed, and not taken off unless the buyer said they qualify                                                                                                            | Otherwise the total is one they may never pay                                                                                                                                                                                  |
| A lower-price alert comes from the same outbox event as the new-quote notification, and replaces it                                                                                                                                            | One quote, one notification, also when the event is delivered twice                                                                                                                                                            |
| News is a complete quote that wasn't there at the last look and is below what the buyer could get without it, for the same buyer, place and payment (`wishlist/engine/price-news.ts`)                                                          | The remembered price alone was wrong once its quote was withdrawn or had ended: ₹15 lakh was compared with a ₹14 lakh nobody could get. By what was _seen_, not by the order of events, so two events can come in either order |
| A showroom's new quote is also compared with the one it replaces, even if a review came in between; another showroom's never is                                                                                                                | Going from 14 to 15 is no news. But that 14 also hid a real drop from 16 to 15 at another showroom, when only "it was replaced" was known and not by which quote                                                               |
| When a showroom moves, everyone who knows one of its quotes is looked at, wherever they are, and an alert is only made if the showroom is still near                                                                                           | Buyers near its old place would keep its price until the next day, and could still be sent to it                                                                                                                               |
| `showroom_activity` says where each entry comes from; before the first one in the admins' log it is unknown, and unknown isn't "shown"                                                                                                         | 0021 wrote down that a showroom had always been what it was that day. 0022 reads the log instead                                                                                                                               |
| Withdrawing, correcting or turning down a quote, and opening, closing or moving a showroom, store `showroom.offers_changed`. Every shortlisted car is also looked at once a day                                                                | The remembered price follows what changed. A quote that ends by date, or a new tax, has no event                                                                                                                               |
| Alerts belong to a subscription (a number that goes up when alerts go on or off, or the purchase changes), checked under a row lock when the notification is made                                                                              | An alert stored before turning alerts off could come alive again when they were turned back on                                                                                                                                 |
| Watchers are looked at 200 at a time, 4 at once, and the rest is another event. One that fails gets an event of its own                                                                                                                        | Ten thousand buyers of one car would hold up every other event, and one failure would start them all again                                                                                                                     |
| Loan and five-year sums are made by the API in whole paise; the page only shows them                                                                                                                                                           | One formula. The last instalment takes the rounding, so the parts add up                                                                                                                                                       |
| The five-year cost counts the price once: price + interest + running − resale                                                                                                                                                                  | Price and instalments together would count the loan twice                                                                                                                                                                      |
| It has only the interest paid in those five years; what a longer loan still owes then is shown beside it                                                                                                                                       | Ten years of interest in a five-year cost made it ₹1.71 lakh too high on ₹10 lakh at 10%                                                                                                                                       |
| The lowest price of a shortlisted car is looked up without a lock, and written only if the item's version is still the one it was looked up for; else it is looked up again                                                                    | Two workers can finish in the other order, and the slow one would put an old price back. Holding a lock during a comparison would hold two connections                                                                         |
| "No showroom has a price" is written too, with a new version                                                                                                                                                                                   | Otherwise a slow worker could still write the price of a quote withdrawn since                                                                                                                                                 |
| A stored lower-price alert is checked again in the statement that makes the notification: car still listed for that purchase, alerts on, same lowest price, quote still visible                                                                | It can wait in the outbox, and the buyer may have turned alerts off meanwhile                                                                                                                                                  |
| Saving a car stores a "price wanted" event with it; the look-up right after is only the quick way. If that fails, the answer is still "saved"                                                                                                  | The car is on the list, so an error would be untrue. The event finds the price later                                                                                                                                           |
| The same save sent again keeps the lowest price                                                                                                                                                                                                | A retry must not move the point alerts start from                                                                                                                                                                              |
| The shortlist's page cursor holds the time as well as the id                                                                                                                                                                                   | A car taken off and put back moves to the top, and took the reader's place in the list with it                                                                                                                                 |
| The loan and the five-year cost are one query with one answer                                                                                                                                                                                  | As two, the new figures were worked out with the old loan's interest until its answer came                                                                                                                                     |
| A report is about one thing: our fair price, a showroom's quote or a saved quote (`subject`)                                                                                                                                                   | With two, whoever answers couldn't know which                                                                                                                                                                                  |
| A report may name a quote only if there was a moment when it was approved, running, not too old, and its showroom open (`shownOffer`, from the reviews and `showroom_activity`); a saved quote only for the same car, place, buyer and payment | Approved once isn't shown: it can be turned down before it starts, or its showroom be closed                                                                                                                                   |
| The link to a corrected quote is only to one that is on show now (`offerOnShow`)                                                                                                                                                               | A correction can end or be withdrawn too                                                                                                                                                                                       |
| A draft and the server's copy of a quote are kept apart. A newer version is reported, and the buyer keeps theirs or opens it                                                                                                                   | A background refresh replaced what they were typing                                                                                                                                                                            |
| Whether a car is on the shortlist is asked for that car                                                                                                                                                                                        | The list comes a page at a time, so it may not be on the page we have                                                                                                                                                          |
| Leaflet with OpenStreetMap's own tiles, loaded when the map is opened                                                                                                                                                                          | No account or key. Their servers are for light use: with real traffic, move to a paid tile provider (`showroom-map.tsx`, `csp.ts`)                                                                                             |

**Left out:** reviews tied to a verified purchase, the purchase tracker, and Hindi and Telugu. The first two need proof
that someone bought (since section 15 a buyer can confirm a purchase, which they could build on); the last needs a
person who reviews the translation.

### 15. The dealer portal (December 2026)

| Decision                                                                                                                                                                                                | Why                                                                                                      |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Who works where is in the database, not in the sign-in token                                                                                                                                            | A token lives on for a minute and more. Somebody taken off a branch must be out at the next click        |
| A branch is a dealer's claim on a showroom we already have; a chosen price becomes an ordinary enquiry                                                                                                  | One catalogue and one enquiry desk. The inbox, emails, consent and deletion work as before               |
| A showroom only ever gets the id of its own thread                                                                                                                                                      | With the request's id, two showrooms could compare notes and see that they compete                       |
| Choosing locks the buyer's request, checks the version, then stores choice, consent, enquiry and event together                                                                                         | Three taps or a lost answer give one enquiry, and never consent without one                              |
| Locks are always taken in the order account, request, dealer, branch, time, booking (a test checks that the dealer comes first in every query)                                                          | Choosing, booking, moving, suspending and closing an account wait for each other instead of deadlocking  |
| A quotation is a numbered version that a trigger keeps from changing; a price must stand until the deadline's day                                                                                       | The buyer chose exactly that price, and can still have it when comparing                                 |
| Totals are worked out by the server; the request has no field for one                                                                                                                                   | The number the buyer compares can't be typed                                                             |
| Two buyers for one time: a unique index on the slots that are taken                                                                                                                                     | It holds across any number of processes. Moving a booking is one UPDATE, so a refusal keeps the old time |
| Two buyers who swap times at the same moment can still deadlock; Postgres ends one, which is tried again, three times at most, and then told "taken". Closing an account is tried again in the same way | Rare, and nothing of the ended one was kept                                                              |
| A demo car's times can't overlap (an exclusion constraint)                                                                                                                                              | A car can't be in two places                                                                             |
| Buyers see "in stock" or a waiting time, never the count, and "ask" once it is a week old                                                                                                               | The count is the dealer's business, and an old one misleads                                              |
| A branch's rates count what began in the period, and what became of just that                                                                                                                           | An answer to last month's request would push this month's rate over 100%                                 |
| A sale counts only when the buyer says so                                                                                                                                                               | A dealer's own word would make every number good                                                         |
| Looking at the number the first time marks the enquiry as passed on                                                                                                                                     | The showroom has it then, and the buyer is told so                                                       |

After a review of the pull request:

| Decision                                                                                                                            | Why                                                                                                                                           |
| ----------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| An enquiry keeps the dealer's branch it was sent to (`enquiries.branch_id`), and a trigger keeps that from changing                 | The buyer agreed to that dealer. Found by its showroom, it went to whoever ran the showroom later. One that had no dealer stays with our team |
| The enquiry of a chosen price has a key with a colon, which a buyer's key can't have, and one that was there before is never linked | A buyer's own enquiry with the same key was taken for it                                                                                      |
| A buyer confirms a sale only after the dealer reported it; the database checks it too                                               | "Confirmed" out of nothing changed the branch's numbers                                                                                       |
| Closing an account blanks rows that were deleted earlier too, and the start of the API does it for accounts closed before           | A removed quote or a branch somebody left kept their name                                                                                     |
| Closing an account cancels the test drives ahead, with the usual message; a dealer who leaves cancels theirs                        | The time was free again and the branch still waited for the buyer                                                                             |

**Not in it:** paying through FairQuote, chat between buyer and showroom, a reminder before a test drive, and moving a
dealership to another owner. If the owner closes their account, the dealership ends and its showrooms are free again.

### 16. Market prices (December 2026)

| Decision                                                                                                                                                                                                                                                                                                   | Why                                                                                           |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| A quote or purchase becomes one **observation** (`market_observations`), keyed by source, id and version; an outbox event says that a source changed, and the source is read again then                                                                                                                    | A replay adds nothing, and a late event can't put an old amount back                          |
| A changed observation has its month and, if it moved, its old month worked out again from the start, under a lock per car, city and month                                                                                                                                                                  | Adding and subtracting drifts. Two workers can't each count without the other                 |
| Per dealer and month only the latest complete, approved quote counts; two showrooms of one dealer are one dealer                                                                                                                                                                                           | Twenty quotes of one dealer would be "the market"                                             |
| Months are India's: 19:00 UTC on 31 January is February                                                                                                                                                                                                                                                    | A buyer's calendar, not the server's                                                          |
| Under `MARKET_MIN_SHOWROOMS` (5, and never less) dealers a month has no value and no counts: in the API, the chart, the table and the download                                                                                                                                                             | "3 showrooms" would already say something about them                                          |
| A month without a figure is `null` and a gap in the line, never ₹0 and never joined up                                                                                                                                                                                                                     | A line across it draws a price nobody quoted                                                  |
| The median, in whole paise; rounding only on screen                                                                                                                                                                                                                                                        | One odd price doesn't move it                                                                 |
| The cash discount counts only when a quote lists one without conditions; exchange, corporate and bundled offers don't                                                                                                                                                                                      | Not everyone gets those. "Doesn't say" isn't ₹0                                               |
| Quoted and paid, and promised waiting and real delivery, are separate figures, and each chart and download names which                                                                                                                                                                                     | Mixed, they would be neither                                                                  |
| A purchase starts from a quote the buyer kept or a private offer they chose; the car, buyer, place and payment are that quote's                                                                                                                                                                            | They can't be typed differently, so the two compare                                           |
| A purchase counts only after a reviewer saw its evidence; the buyer can take it back, which removes it from every figure in the same transaction, and deletes the evidence                                                                                                                                 | It is theirs. Consent that can't be taken back isn't consent                                  |
| Dealer accuracy: the median absolute difference between invoice and accepted quote, for the same charges, from 10 matches; what was left out is counted beside it                                                                                                                                          | A buyer who added accessories didn't get a wrong quote                                        |
| Premiums only next to others for the same cover, years and add-ons; a quote that doesn't say is left out, and the page says so                                                                                                                                                                             | The cheapest premium is often the thinnest cover                                              |
| A price `MARKET_UNUSUAL_PERCENT` (15) off the median of the _other dealers_ (at least three) goes to a reviewer with that baseline. It keeps counting until someone decides, and nothing changes the price itself. The daily look also finds one that came in before there was anything to compare it with | A rule finds; a person decides                                                                |
| Once a day everything is compared with its sources, and differences are repaired and counted (`fairquote_market_corrections_total`)                                                                                                                                                                        | A lost event would be wrong for ever. On the first start it also brings in all earlier quotes |
| The same months of other years are shown side by side, with how many showrooms, and no forecast                                                                                                                                                                                                            | Last December's discount promises nothing                                                     |

After reviews of the pull request:

| Decision                                                                                                                                                                                             | Why                                                                                                  |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| An observation keeps the dealer and the RTO it was first recorded with. A dealer who leaves or sells takes nothing along, and the next one inherits nothing                                          | Looked up when read, a new owner got the old one's bills, and old months changed                     |
| The first dealer we learn of for a showroom gets its earlier observations too, but only to count as one dealer (`dealer_certain` = false): what was bought before their time isn't held against them | Two showrooms of one dealer were two votes until we knew. Five become four, and the figure is hidden |
| Another city for an RTO moves its figures; a showroom that moves leaves its past where it was                                                                                                        | The first is a new name, the second a new place                                                      |
| Taking a purchase back, or closing the account, works the months out again on that very transaction, and blanks the amount on its flag. Figures with purchases in them aren't cached                 | Through an event it could still be seen for a while, and for ever if events stopped                  |
| Everything that stores an observation or a flag holds that source's lock and reads the source again under it. Locks go source, showroom, RTO, month, in order of name                                | The daily look could write down a price that was taken back while it was looking                     |
| A quote is compared with other dealers only; a purchase with every other purchase                                                                                                                    | A dealer's own earlier quote made them look usual, or filled up the three                            |
| A flag keeps what it was compared with on that day, also if later prices would say otherwise                                                                                                         | The reviewer decides on what they saw; the decision stays                                            |
| Approving a purchase needs the number on the invoice; one number counts once for each showroom and financial year                                                                                    | The same invoice could be told from a saved quote and from a private offer                           |
| A saved quote is what the buyer typed, so it counts for a dealer's accuracy only if the reviewer saw that it is theirs. Otherwise it is counted as left out                                          | A dealer was held to a quote that may have been another's                                            |
| The daily look reads a month once and works out all of it together (30,000 prices of one car: 0.1 s)                                                                                                 | One query for each price grew with the square                                                        |
| The daily comparison says that it is busy; it is taken over only after an hour of silence                                                                                                            | A long first run would have started twice                                                            |

**Not in it:** forecasts, a photo upload for invoices (the reference is written, as with quotes), and insurance details
in the CSV upload of quotes: those are added in the form.

### 17. Market figures that may not be shown (December 2026)

| Decision                                                                                                                                                                                                                                                    | Why                                                                                                                                                                           |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A month is shown only while nothing it rests on is behind: a source that changed (`is_stale`, set on the transaction of the change), a showroom that has a dealer now, an RTO that is part of another city. The reader checks this in the tables themselves | Two showrooms turned out to be one dealer's, and the figure of "five" stayed until the event arrived. Now it is hidden from the commit on, also if no event is ever delivered |
| Only working the source in again clears `is_stale`, under the source's lock, after reading its newest state                                                                                                                                                 | A slower, older run could have declared the month fine again. No counter of generations is needed: the version of the source is one                                           |
| No figure is cached, the insurance range neither                                                                                                                                                                                                            | A minute is long enough to show what may not be shown                                                                                                                         |
| Whose showroom it was, and where, is written down when the quote or purchase is reviewed (`market_origins`). A purchase from a private offer goes to the dealer who made that offer                                                                         | Worked in late, it went to whoever had the showroom by then                                                                                                                   |
| Turning down a purchase that counted takes it out on the same transaction, before its invoice is free for another one                                                                                                                                       | Both could count for a while. Its amounts and the reason stay: it isn't a withdrawal                                                                                          |
| The reviewer reads the date on the invoice too. That date decides the financial year of its number, and the month it counts in                                                                                                                              | The buyer's date did: 31 March in one report and 1 April in another made one invoice two                                                                                      |
| An invoice number is compared over all showrooms of the dealer who sold the car, also after one of them went to another dealer                                                                                                                              | They have one GST registration and number their invoices together (CGST Rule 46: once in a financial year)                                                                    |
| Purchases approved without that date go back to "To be checked" (0026), with a line in the activity log                                                                                                                                                     | Nobody ever checked it. Taking the buyer's date as checked would hide the duplicates it was meant to find                                                                     |
| Who wrote an invoice is read once, on the approval, and stored with it (`seller_dealer_id`). An index allows its number once for each dealer and financial year                                                                                             | Two looks could see two owners. A comparison alone can be got around by the next piece of code that approves                                                                  |
| A correction takes the origin of the quote it corrects, however many corrections back                                                                                                                                                                       | It got the showroom's owner of that day when nobody had worked the first one in                                                                                               |
| The daily comparison also reads every source again whose observation is stale                                                                                                                                                                               | A purchase sent back by 0026 isn't "decided on", so a lost event would have hidden its months for ever                                                                        |
| What is stale isn't used to say which price is unusual                                                                                                                                                                                                      | It may be about to change or go                                                                                                                                               |

**Known limits.** When two showrooms are found to be one dealer's after both had an approved purchase with the same
invoice number, both stay approved: the comparison is made on approval. For reviews from before 0026 that were never
worked in, the showroom as it is now stays the best we can say.

### 18. Before real buyers (December 2026)

| Decision                                                                                                      | Why                                                                                                                               |
| ------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| A production API without its safety settings doesn't start; one variable overrides that, loudly               | A warning in a log is read by nobody. Each of these has a default that is quietly wrong with real buyers                          |
| "What can we price?" is a command that asks the price service itself, for each day on which something changes | A second set of rules for "complete" would drift from the first. A rule that ends on 31 December is a gap on 1 January, not today |
| Rules nobody compared with the official text count as not ready                                               | Only a person can do that. The arithmetic being right says nothing about the rate                                                 |
| Approving a dealer needs how it was checked, in the log only                                                  | The decision could not be explained a year later. A GSTIN's check digit finds typing errors, not lies                             |
| One test tries every address with an id as somebody else, and fails when an address is missing from it        | A check for each feature leaves out the feature nobody thought of                                                                 |

### 19. More than one process, when it is needed (December 2026)

| Decision                                                                                        | Why                                                                                                                                               |
| ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| One process stays the default. Redis and the worker are switched on by a setting                | Nothing we measured asks for them yet, and each is one more thing that can break                                                                  |
| Without Redis, a process counts by itself, and it has been counting all along                   | Letting everybody through would switch protection off for whoever can overload Redis; refusing everybody would make Redis a second way to be down |
| Routes with a limit of their own count double meanwhile                                         | They write, or are expensive, and with two processes that is the same total as before                                                             |
| After a failure Redis is left alone for 5 seconds                                               | Otherwise each request waits a quarter of a second in vain                                                                                        |
| The worker is the same code with another entry point                                            | A second set of wiring would drift                                                                                                                |
| A claim on a stored event is extended while it is worked on, and the number of the try names it | One that takes over 30 seconds was handed to a second process, and could write its error over that one's                                          |
| What a process counted without Redis is added to the caller's next request                      | Redis may come back empty: everybody who had used up their limit got a second one                                                                 |
| Whether Redis is well is asked by counting something                                            | A full or read-only Redis still answers a PING                                                                                                    |
| Only the newest claim on an event may say that it is delivered                                  | A late process said it for one that then failed, and nobody tried again                                                                           |
| Each job writes down when it last got done (`background_jobs`), and every process looks at that | A process that died can't report itself, and with no events waiting nobody missed it                                                              |
| A shutdown tells the jobs to end, and waits for them before it closes the database              | They were cut off, and the market comparison then stood still for an hour                                                                         |
| Large repositories stay as they are (FQ-G08)                                                    | Size alone isn't a fault. Splitting them changes much and fixes nothing that anybody noticed. Split one when a change to it is hard               |

### 20. Anywhere in ten states, and nothing made up (December 2026)

| Decision                                                                                | Why                                                                                                               |
| --------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| A buyer says where they are before a page about buying opens                            | Tax, fees and showrooms depend on it. A default place answered for Hyderabad whoever asked                        |
| The app has no sample prices: the demo mode is gone, and made-up data is for tests only | A made-up price looks like a real one. An empty page is honest                                                    |
| Pincodes come with the code (`data/places`), loaded by `db:migrate`                     | Every database needs them, nobody can type 12,000, and a service that finds them would learn where our buyers are |
| Loading adds what is missing and changes nothing                                        | Staff correct names and positions, and give pincodes their RTO; a release must not undo that                      |
| A pincode may have no RTO: then the state's own rules apply                             | Road tax is the same all over most states. Where a rule is for one RTO only, we say that we can't price it        |
| A wrong position is left out, not guessed                                               | "Use my current location" would lead somebody to the wrong state's taxes                                          |
| Showrooms, private offers and alerts stay inside the buyer's state                      | Across a border another state's tax applies, and the prices can't be compared                                     |
| The chosen place wins over the place of the last price check                            | Somebody who moves changes it once                                                                                |
| Old demo rows are withdrawn (`db:retire-demo`), not deleted                             | We never delete                                                                                                   |

### 21. A website for buyers (December 2026)

| Decision                                                                                                                           | Why                                                                                                                                                                   |
| ---------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Buyers get a website, staff and dealers work under its header                                                                      | It looked like a tool for work. Somebody who wants to buy a car wants to see cars first                                                                               |
| Cars, prices and showrooms are open without an account                                                                             | Nobody signs up to look into a shop window. An account is asked for where something is kept, or a showroom is contacted                                               |
| Showrooms' prices are public                                                                                                       | The owner's decision. Private offers, customers and stock stay with the showroom they belong to                                                                       |
| One request gives every car with its price, another the showrooms near by, a third one showroom's prices                           | The page would otherwise ask once for each car                                                                                                                        |
| What buyers compare besides the price is a table of its own (`car_details`), each row with its source                              | Most cars have none at first, and a figure nobody can check is worth nothing                                                                                          |
| Details left out of an update stay as they are                                                                                     | An old file without the new columns would have emptied them                                                                                                           |
| The better figure is marked only where it is better: not for equal figures, and not petrol mileage against an electric car's range | A mark that means nothing teaches people to ignore the others                                                                                                         |
| A visitor's pincode stays in the browser until they sign in                                                                        | They would have to choose it again on every visit. It is an area, not an address, and it leaves the browser at sign-in                                                |
| Cars have real photos or none, up to 40 for a model, each of a named part of the car (`car_photos`)                                | A drawing looks like a toy. With names for the parts, staff see what is still missing                                                                                 |
| The first exterior photo stands for the car in lists                                                                               | One rule everywhere, and staff can change which one it is                                                                                                             |
| A 360° view is one JPEG with 12 to 36 pictures in it                                                                               | One request instead of 24, and it turns without waiting once it is here                                                                                               |
| The browser of whoever uploads takes the pictures out of a film                                                                    | A walk around the car with a phone is enough: no turntable, no tool to pay for, and no film on our server                                                             |
| A photo can't be stored without its author, licence and page. Licences without business use, or without changes, can't be chosen   | Copying a photo from a car website is somebody else's work, and whoever uploads it may not know                                                                       |
| Photos are in Postgres, at most 400 KB (a 360° view 1.5 MB), made small in the uploader's browser                                  | A pilot needs no file store of its own: 30 models with 20 photos are about 200 MB. Beyond that they belong in one. Drawn again, a photo also loses where it was taken |
| The API reads the size from the bytes, and takes JPEG only                                                                         | What a file says about itself proves nothing                                                                                                                          |
| Browsers keep a photo for a day, not for ever                                                                                      | One that has to be taken down must disappear                                                                                                                          |

### 22. One look, and our own story (December 2026)

| Decision                                                                                              | Why                                                                                                         |
| ----------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| The look comes from Indian roads: sign boards, number plates, kilometre stones                        | The logo is a number plate already, and no other car site looks like it                                     |
| One header, no second row of links                                                                    | The owner's decision: no other site has one, and it looked out of place                                     |
| "Buy this car" offers three ways on, and says that the showroom is paid                               | Buyers looked for a button to buy with. We take no payments yet                                             |
| "My purchase" is a road with four stops, worked out from offers, enquiries, test drives and purchases | It says how far somebody is. Writing to a showroom is not choosing it, and a booked drive is not a done one |
| "Open now" only where the opening hours leave no doubt                                                | A wrong "open" sends somebody there for nothing                                                             |
| No ratings, reviews or customer numbers                                                               | We have none yet, and made-up ones would mislead                                                            |
| An unknown address is "not found" instead of a sign-in                                                | A visitor with a typing mistake was asked for a password. Only plainly written addresses count as unknown   |
| A lost request for somebody's rights is sent twice more, then offers "Try again"                      | An admin was told "No access" when the connection had dropped                                               |

## Checklist for new backend code

Ask these before opening a PR:

**Design**

- [ ] Is the code in the right layer? (No SQL in services, no business rules in controllers, no Fastify in services.)
- [ ] Does each class get what it needs through its constructor, and is it built in `container.ts`?
- [ ] Is a new kind of storage or provider behind an interface (Repository, Strategy)?
- [ ] Is anything process-wide (pool, client) a singleton created only in `container.ts`?

**Concurrency**

- [ ] Can two requests, or two processes, do this at the same moment? What does Postgres see?
- [ ] Do related writes run in `withTransaction()`?
- [ ] Is a read-then-write protected by a row lock (`FOR UPDATE` / `FOR NO KEY UPDATE`) or a constraint?
- [ ] Does it save something about a person? Then through `withOpenAccount()`.
- [ ] Is there a test that runs it concurrently against real Postgres, ideally from two pools?
- [ ] Is anything shared between requests (a cache, a module variable) immutable or frozen?

**Resources**

- [ ] Is every `pool.connect()` released on every path, including errors?
- [ ] Is anything CPU-heavy (> a few ms) kept off the request path?
- [ ] Does per-process state (pool, cache, counters) still make sense with N replicas?

**Failure**

- [ ] Does the caller get the original error, not one from cleanup code?
- [ ] Are failures never cached?
- [ ] If something must happen after a commit (tell someone), is it an outbox event, and is its handler idempotent?
- [ ] Does shutdown close what this code opened?
- [ ] Does a log line, or an error that will be logged, hold a name, number or message?
- [ ] Does each test set up what it needs? Run the file alone, and with `--sequence.shuffle.tests`.
