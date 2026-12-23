# Operations

What to do outside the code: backups, watching the API, and data that needs a person's eye.

## Backups

Postgres holds everything except accounts (Clerk). Use your host's automatic backups with
point-in-time recovery if it has them, and also keep a copy somewhere else.

```sh
# Every night, to storage outside the database's host.
pg_dump --format=custom --no-owner --file=fairquote-$(date +%F).dump "$DATABASE_URL"

# Restore into an EMPTY database, never over the live one.
createdb fairquote_restore
pg_restore --no-owner --exit-on-error --dbname=fairquote_restore fairquote-2026-12-24.dump
```

- The file holds buyers' names and numbers: encrypt it, limit who can read it, and delete old
  copies on the same schedule as `ENQUIRY_KEEP_DAYS`.
- Restore one every month and open the app on it. A backup nobody has restored is a guess.

## Watching the API

| Watch                                          | Means                                                           |
| ---------------------------------------------- | --------------------------------------------------------------- |
| `GET /healthz` fails                           | The process is down                                             |
| `GET /readyz` fails                            | The database can't be reached                                   |
| Log lines with `level` 50 or 60 (error, fatal) | A bug or an outage. Each has the request id the user saw        |
| "Couldn't be delivered" on the admin home      | A notification or email failed 20 times; see the `outbox` table |

Point an uptime checker at `/readyz` and an alert at error-level logs; every log line is JSON.

## Check by hand

- **Tax rules** come from secondary sources. Compare them with the government order, and look at
  the "Ends soon" badges on Tax and insurance every month.
- **Insurance range and fixed fees** are indicative until replaced with real figures.
