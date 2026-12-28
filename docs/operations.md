# Operations

What to do outside the code: backups, watching the API, and data that needs a person's eye.

## Backups

Postgres holds everything except accounts (Clerk). Use your host's automatic backups with
point-in-time recovery if it has them, and also keep a copy somewhere else.

```sh
cd backend
# Every night, to storage outside the database's host. Writes the dump and, next to it, a .json
# with what it holds: rows per table, a fingerprint of the price history, a few known prices.
DATABASE_URL=… npm run db:backup -- fairquote-$(date +%F).dump

# Every month, and before a release: restore into an EMPTY database, never over the live one.
createdb fairquote_restore
RESTORE_DATABASE_URL=… npm run db:verify-restore -- fairquote-2026-12-24.dump
```

- Both need `pg_dump` and `pg_restore` of the server's **major version** (16 for 16) and say so if
  yours differ. Keep the `.json` with its
  dump.
- `db:verify-restore` ends with an error and says what differs if the copy isn't the backup. A
  backup nobody has restored is a guess.
- The file holds buyers' names and numbers: encrypt it, limit who can read it, and delete old
  copies on the schedule you decided ([data-retention.md](data-retention.md)). Drop the restored database afterwards.

## Watching the API

| Watch                                          | Means                                                    |
| ---------------------------------------------- | -------------------------------------------------------- |
| `GET /healthz` fails                           | The process is down                                      |
| `GET /readyz` fails                            | The database can't be reached                            |
| Log lines with `level` 50 or 60 (error, fatal) | A bug or an outage. Each has the request id the user saw |

Point an uptime checker **from outside** at `/readyz`: the API can't report its own death. Every log
line is JSON.

### Metrics

Set `METRICS_TOKEN` and `GET /metrics` answers a request with `Authorization: Bearer <token>` in
Prometheus's text format. Scrape each replica by itself; the numbers are per process.

| Name                                                 | What                                                     |
| ---------------------------------------------------- | -------------------------------------------------------- |
| `fairquote_http_requests_total{method,route,status}` | Requests; `status="5xx"` are errors                      |
| `fairquote_http_request_seconds`                     | How long they took (histogram)                           |
| `fairquote_db_pool_wait_seconds`                     | How long queries waited for a database connection        |
| `fairquote_db_pool_{connections,idle,waiting}`       | The pool right now                                       |
| `fairquote_db_up`                                    | 1 if the database answers                                |
| `fairquote_jobs_failed`                              | Notifications and alerts given up on after 20 tries      |
| `fairquote_rate_limit_fallback_total`                | Requests counted by one process alone, for want of Redis |
| `fairquote_app_errors_total`                         | Pages that broke in a browser, as the app reported them  |
| `fairquote_oldest_pending_notification_seconds`      | How late the oldest undelivered one is                   |

### Alerts

The API checks itself every minute and emails `ON_CALL_EMAILS` (needs `BREVO_API_KEY` and
`EMAIL_FROM`) when something breaks, again every hour while it lasts, and when it is over. The same
goes to the log. An alert that can't be sent is tried again every minute, even if the problem is over
by then, and "over" never comes before the problem; a restart forgets it, the log doesn't. Each address gets its own email, so a mistyped one
keeps it from nobody else. After setting it, and whenever that person changes: `npm run alerts:test`, and
check that it arrived.

| Alert                  | When                                                               | What to do                                                                                                                                                                        |
| ---------------------- | ------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `database_down`        | It doesn't answer                                                  | Look at the host. The API recovers by itself once it is back                                                                                                                      |
| `server_errors`        | 5 or more in a minute                                              | Error lines in the log, by request id. Just released? Go back ([release-checklist.md](release-checklist.md))                                                                      |
| `app_errors`           | 5 or more broken pages in an hour                                  | Log lines "a page broke in someone's browser": what, and on which page. Anyone can send these, so look before you act                                                             |
| `slow_requests`        | Over 1 s for the slowest 5% (20+ requests)                         | Which route, in the metrics. Then the database's slow queries                                                                                                                     |
| `database_connections` | Over 0.25 s wait for the slowest 5%                                | Raise `DATABASE_POOL_MAX`, keeping replicas × that under Postgres's `max_connections`                                                                                             |
| `shared_limits`        | Redis doesn't answer (only with `REDIS_URL`)                       | Look at Redis. Buyers notice nothing; the limits are looser until it is back, see "More than one process"                                                                         |
| `background_work`      | A regular job, or delivery, wasn't done by anybody for three turns | Is the worker running (or `BACKGROUND_JOBS=on` on an API)? Its log says why a job failed: `SELECT * FROM background_jobs`                                                         |
| `late_notifications`   | The oldest is over 10 minutes late                                 | Usually the database, or Brevo (its daily limit, or an unknown server address). They go out by themselves afterwards                                                              |
| `failed_jobs`          | Any given up on                                                    | `SELECT id, kind, last_error FROM outbox_events WHERE delivered_at IS NULL AND attempts >= 20`. Fix the cause, then `UPDATE … SET attempts = 0, next_attempt_at = now()` for them |

## How fast is it?

`npm run load:test -- http://localhost:8080 20 30` plays 20 buyers for 30 seconds and prints the p95.
Only against a copy with its own database, started with `TRUSTED_PROXY_HOPS=1`, so each request
counts as another visitor's and the rate limits don't get in the way. Results so far are in
[release-checklist.md](release-checklist.md).

## Email

All email goes through [Brevo](https://www.brevo.com). Without it the app works; nobody is emailed.

1. Make an account, and verify your own domain (Senders, Domains & Dedicated IPs → Domains) with the DNS
   records Brevo shows. Without them many emails land in spam.
2. SMTP & API → API keys: make a key (`xkeysib-…`) and set `BREVO_API_KEY` and `EMAIL_FROM`
   (`FairQuote <hello@your-domain>`).
3. `npm run alerts:test`, and look at the email that arrives.
4. Security → Authorized IPs: add your server's outgoing address. After 30 days without a new one Brevo
   blocks unknown addresses by itself, and a server that moved can't send (401).

**The free plan** sends 300 emails a day, all kinds together, campaigns included. By Brevo's help page up
to 1,000 more wait in its queue and anything beyond is lost, and emails carry a "Sent with Brevo" mark.
One new enquiry is one or two emails, and each later change of its status one more.

## Enquiries

Without `SHOWROOM_ENQUIRY_EMAILS`, someone has to pass each enquiry on from the inbox ("Send on
WhatsApp", then "Mark passed to showroom"). To let the API email the showrooms:

1. Set up Brevo ([Email](#email)).
2. An admin who didn't type it confirms each showroom's address on Showrooms and cars: "Confirm it", "Send code", then ring the
   showroom on a number you trust (not one from the same email) and enter the code it reads out.
   Enquiries for the others stay in the inbox. A changed address has to be confirmed again.
3. Set `SHOWROOM_ENQUIRY_EMAILS=on` and `ENQUIRY_ALERT_EMAILS` (told only about the ones left for you).

4. Tell Brevo where to report emails that don't arrive. Make a token (`openssl rand -hex 32`), set it as
   `BREVO_WEBHOOK_TOKEN` on the API, and give it to Brevo once:

   ```bash
   curl https://api.brevo.com/v3/webhooks \
     -H "api-key: $BREVO_API_KEY" -H "content-type: application/json" \
     -d '{"type": "transactional", "description": "FairQuote: not delivered",
          "url": "https://<the API>/v1/webhooks/brevo",
          "events": ["hardBounce", "softBounce", "blocked", "invalid"],
          "auth": {"type": "bearer", "token": "<BREVO_WEBHOOK_TOKEN>"}}'
   ```

An email that comes back later returns its enquiry to the inbox as new, with a note, and tells
`ENQUIRY_ALERT_EMAILS` and the buyer, who had read that the showroom has it. Without step 4 it looks passed on. Enquiries made before you switched it on aren't emailed.

## Reported prices

Buyers can say that an amount is wrong, under a fair price, a quote audit or a showroom's quote. Look at **Reported prices**
in the admin pages every working day; the buyer sees the status and is told when it changes.

1. Look the amount up where it comes from (the price list, the rule, the showroom's proforma).
2. Wrong: correct the price or quote on its own page first, then answer the report as "Corrected".
   Right: "Checked, not changed", with the reason. The answer is what the buyer reads: no names, no documents.

Quotes that buyers saved keep the amounts of the day they were saved. They can check one again at
today's prices.

## Photos of cars

Showrooms and cars, "Edit" at a car. The photos are shown for every variant of the model, 40 at most. "Still
missing" says which parts nobody has photographed yet.

**In one visit to a showroom, about 20 minutes a model.** Ask the manager first. Hold the phone sideways, choose
a clean car in daylight, and keep people, number plates and other cars out of the picture.

1. Exterior: front, front and side, side, rear, lights, wheels, boot open, engine.
2. Interior: dashboard, steering wheel, screen, gear lever and controls, front seats, rear seats, roof, storage.
3. 360° exterior: film one slow walk around the car, about 30 seconds, always at the same distance, and stop where
   you began. The browser takes 24 pictures out of the film. 12 to 36 photos taken all round work too.
4. 360° interior: sit in the middle of the car and film while you turn once around, slowly.

Choose many files at once. Each photo is taken for the next missing part: correct that before you save. The first
exterior photo stands for the car in every list, and "Show first" moves another one there. A new 360° view takes
the place of the one before.

- **Where else from.** Wikimedia Commons (search the model; the file's page names the author and the licence), or
  photos a maker or a showroom allowed in writing. Never CarWale, CarDekho, or a maker's site without permission.
- **Which licence.** CC0, CC BY and CC BY-SA are fine. One with **NC** or **ND** is not. Copy the author's
  name and the address of the file's page exactly.
- **Which car.** The one sold in India today: after a facelift, the old photo is of another car.
- **Somebody complains?** "Take down" at once, and look at it afterwards. A browser that has shown it may keep it
  for up to a day.

## Dealers

A new application waits on Admin, Dealers. It is not announced by email, so look there every day.

1. Read the papers: is the GSTIN theirs (search it on the GST portal), and does the dealership agreement
   name them? Approve and write down how you checked (which page, which paper, whom you rang), or reject
   and say why: they read that, and may apply again. How it was checked is only in the activity log,
   with your name and the time. Write no private details of the person there.
2. They then ask for their showrooms, one by one, each with its own proof. Ring the showroom on the
   number we have. Approving gives them the enquiries of that showroom, with names and numbers.
3. Something wrong later: "Suspend" stops the dealer and all their people at once. "End" takes one
   showroom away, with its enquiries: a dealer who takes the showroom over sees only new ones. Buyers can't choose their prices any more; a test drive already booked stays, so
   tell those buyers yourself.

`ENQUIRY_KEEP_DAYS` also removes the name and number from test drives that long ago.

## Two people

Nobody approves a quote, or confirms a showroom's email address or WhatsApp number, that they entered
themselves. So you need two accounts of two people: an editor who enters and an admin who approves, or
two admins. While one person really does everything, set `SECOND_PERSON=off` on the API (it warns at
start), and set it back as soon as there are two.

The inbox offers a showroom's WhatsApp number only once an admin has confirmed it, on Showrooms and
cars: ring the showroom on a number you found somewhere else, ask for its WhatsApp number, then
"Confirm it" and write down how you checked. We can't prove it for you: your word is what is kept.
After migration 0020 none is confirmed yet.

"We don't know who entered this": the showroom is from before that was recorded. One person opens it,
checks the address and number, and saves; then another confirms.

## Price trends

- They fill themselves: from approved quotes, and from purchases that an admin approved. After migration 0025 the first
  start of the API brings in all earlier quotes; that can take a few minutes. Until five dealers have a quote for the
  same car, city, buyer and payment in a month, the page says "Not enough data yet". That is right, not broken.
- **Paid prices** (admin): compare the invoice with the amounts, type the number and the date that are on the
  invoice (not what the buyer said), and tick "The quote is this
  showroom's too" only if you saw that. "It matches the invoice" makes it count; "Reject" is
  final for that one, the buyer reads your reason and may send another.
- After migration 0026, purchases that were approved before wait under "To be checked" again: read the date on their invoice.
- A month can be gone for a few seconds after you review or withdraw something in it: it is being worked out again. If it
  stays away, look at the outbox (`fairquote_outbox_*` in the metrics).
- **Unusual prices** (admin): look at the proforma. "Leave it out" only takes it out of the figures; buyers still see the
  quote. If the quote is wrong, correct it on Showroom quotes.
- The insurance range needs the cover, years and add-ons on each quote (Showroom quotes → What the insurance covers).
- A new city: give its RTOs the same city name on Areas. Without one, each district counts as its own city.
- Once a day the API compares the figures with their sources. `fairquote_market_corrections_total` in the metrics should stay at 0;
  if it rises, an event was lost or a row was changed by hand.

## More than one process

**Start with one.** One API process served about 390 requests a second on two cores that it shared with the
database and the load generator, with the regular jobs running. Add these when the numbers ask for it.

**A second API process** needs `REDIS_URL` on both, or a caller gets each limit twice. Counting is all Redis
does here: nothing is lost if it is emptied. When it doesn't answer, a request waits a quarter of a second at
most, then each process goes on with its own count and asks Redis again every 5 seconds. Until then a caller
gets each limit once from each process, and half of it on routes with a limit of their own (writes, exports,
budget search). There is an alert, also for a Redis that answers but can't count (full, or a read-only copy).
When it is back, each process adds what it counted meanwhile, so nobody gets a new allowance, even if Redis
comes back empty. Tried with two processes and a limit of 60: 60 of 80 requests answered together; with Redis
stopped, no more than 60 from each; Redis back and empty, 1 of the next 80.

**A worker** (`npm run start:worker`, in Docker `node dist/worker.js`) takes over emails, notifications,
market figures and the regular jobs. Set `BACKGROUND_JOBS=off` on the APIs only once it runs; for a while
both may do the work, that is safe. If nobody does,
the APIs say so within 5 minutes (`background_work`), and months whose sources changed stay hidden. It has the same settings as the API and answers only
`/healthz`, `/readyz` and `/metrics` on its `PORT`.

- Connections: give it `DATABASE_POOL_MAX=4`. All API processes and workers together, plus 5 for backups and
  yourself, must stay below Postgres's `max_connections`.
- `/readyz` fails when it hangs: have your hosting restart it on that, not on `/healthz`.
- Stopping it is safe: it finishes the event in hand, long jobs end at the next quote, and only then is the
  database closed. The rest waits, and the next process goes on at once.
- What it brings, measured on two cores while 10,800 quotes were taken in for the first time (20 s, 10
  clients): the slowest 5% of buyers' requests took over 70 ms without that job, 73 ms with it in the API, and
  82 ms with it in a worker **on the same machine**, where it simply got more done (1,375 quotes instead of
  564). So it helps once it has a machine of its own, not before. Without load the first time took 63 s
  for all of them, and each day after that 39 s.

## Releasing with more than one API process

Migrate, replace every API process, and only then put the new app out. Meanwhile:

- An admin page of the older app can't confirm a WhatsApp number, and one that was open before still
  writes to the number it shows. Ask staff to reload the page once the release is done.
- The new app with an older API hides showrooms' WhatsApp numbers and email addresses in the inbox, and
  "Send on WhatsApp" fails; nothing is sent.
- Shortlisted cars whose price nobody has looked at today are looked at every 10 minutes, so mostly just after midnight in India.
- Migrations 0021 and 0022 start the record of when showrooms were open, from what admins saved before. Where the log says
  nothing it is unknown, and buyers can't report quotes that ended in that time. Quotes on show today aren't affected.
  See `SELECT * FROM showroom_activity WHERE source = 'unknown'`.
- 0022 drops two columns that an API built from 0021 alone uses. Restart every such process after it; until then
  saving to the shortlist fails there.
- An account closed through an older API is finished by the newer one, when it starts and once a day.
  Restart one API process when the last older one is gone, and it is done at once.

## Check by hand

- **Showroom quotes** are hidden from buyers until a reviewer has compared them with the proforma and
  approved them: "Quotes to review" on the admin home. The proforma stays where you keep it (a private
  folder); the review stores only where that is.
- **Tax rules** cite their order or Act, but a person still has to compare them. "Tax rules to check" on the admin home lists those
  nobody has compared with the government order yet. Look at the "Ends soon" badges every month.
- **"Buyers without a price"** on the admin home should be empty: those cars miss a rule for some
  buyers, or have two.
- **Role changes** that show "check what they have now" in the activity log were interrupted: open the
  Team page and set the role again if it isn't right.
- **The insurance range and the number plate's price** are estimates. Replace them on Tax and insurance
  once you have insurers' quotes and an invoice.
- **The electric car waiver** ends on 31 December 2026 (G.O.Ms. No. 41). Change its end date only when
  the government has issued an order.
