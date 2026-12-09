# Challenges and decisions

The interesting choices in this project, and the problems that tests uncovered along the way. Each entry follows *context → decision → trade-off*.

## Money

**Integer minor units, never floats.** `0.1 + 0.2` is `0.30000000000000004` and `19.99 * 100` is `1998.9999999999998`, which is unacceptable for a finance app. Amounts are stored as `bigint` paise/cents and travel through the API as integers. The browser parses what the user typed with integer arithmetic only (`lib/money.ts`) and divides by 100 only to *display* a value. Tests pin the classic traps (`19.99` → `1999`) and the server rejects floats outright.
*Trade-off:* every number needs formatting at the edge, and zero-decimal currencies (JPY) need the currency's digit count.

**Balances are computed, not stored.** An account balance is `opening balance + SUM(transactions)`. Storing a running balance would drift whenever a transaction is edited, deleted, imported or created concurrently (two simultaneous requests both read 1000 and write back different results). Computing makes the transactions the single source of truth. The same principle drives the dashboard totals, budget progress and alerts: **nothing derived is ever persisted.**
*Trade-off:* a `SUM` per request, which an index makes trivial at personal-finance volumes.

## Authentication and authorization

**Short-lived access token in memory + rotating refresh token in an httpOnly cookie.** The access JWT (15 min) is never written to storage, so XSS can't lift it from `localStorage`; the cookie can't be read by scripts at all. Refresh tokens are opaque, stored only as an HMAC, single-use, and **revoked as a family if a used token reappears** (a sign it was copied). That is what makes logout real, which a pure stateless JWT can't do.
*Challenge:* single-use tokens plus React StrictMode's double effect would send two simultaneous refreshes and trip the theft detector, logging the user out. The client therefore shares one in-flight refresh promise.
*Known limit:* two browser tabs opening at the same instant can still race; a short grace window or the Web Locks API would close it.

**404, not 403, for other people's data.** A 403 confirms an id exists. Every lookup is `WHERE id = ? AND user_id = ?`, so someone else's row is simply "not found". Isolation is asserted per endpoint in the e2e suites (user B tries user A's ids).

**Private by default.** A global guard protects every route; only `@Public()` routes opt out. A new endpoint added later is safe even if its author forgets to protect it.

## Data and migrations

**Migrations, never `synchronize`.** Schema changes are reviewable SQL in git. CI applies every migration to an *empty* database and then verifies the entities and migrations are identical (`migration:generate --check`), so a forgotten migration fails the build.

**Partial unique indexes for "one overall budget".** A budget has a nullable `category_id` (NULL = all spending). A plain `UNIQUE (user, category, currency)` allows unlimited overall budgets because NULLs never compare equal in SQL. Two partial indexes (`WHERE category_id IS NULL` / `IS NOT NULL`) enforce the rule in the database.

**`category_source` (manual vs rule).** Rules should improve uncategorised data without ever overwriting a category the user chose. One nullable enum records who set it. *A test caught a bug here:* deleting a category set `category_id` to NULL through the foreign key but left a stale `manual`/`rule` flag. Deletion now clears it in the same database transaction.

## Statement import

**Background job, atomic insert.** Parsing and inserting run in a BullMQ worker, and all inserts happen in one database transaction, so an import lands completely or not at all and re-running a file is safe. The upload is deleted as soon as the job ends, because bank statements are sensitive.
*Challenge:* BullMQ 6 needs the `ioredis` client installed explicitly under native ESM. Without it the worker looped on errors and hung the test run, which pointed straight at the missing dependency.

**Duplicate detection with an occurrence number.** A row's hash is `account | date | amount | normalised description | occurrence`. The occurrence counter is what keeps two genuinely identical ₹120 coffees on one day from being "duplicates" of each other, while re-uploading the same file reproduces the same hashes. A partial unique index `(account_id, dedupe_hash) WHERE dedupe_hash IS NOT NULL` makes the database the final judge, and `INSERT … ON CONFLICT DO NOTHING` skips repeats.
*Known limit:* a transaction typed by hand has no hash, so the same row later arriving in a statement is not recognised as a duplicate.

**Stateless preview.** The browser keeps the file and re-sends it with the chosen mapping for each preview, so the server stores nothing between wizard steps (no temp files to clean up) and the preview is produced by the *same parser* the real import uses.

## Dashboard and budgets

**One currency at a time.** ₹1,000 + $10 isn't 1,010 of anything. Every aggregate filters on a currency; a picker appears only when the user has several.

**"This month" runs to the month's last day**, so future-dated entries (scheduled rent) count. This is a deliberate choice, and the visible date range makes it explicit. The alternative (month-to-date) is a one-line change.

**Budget status uses cross-multiplication**, `spent * 100 >= threshold * limit`, not a division, so there's no rounding error at the boundary. Spending exactly the limit is *warning*, not *over*. The month-end pace projection waits three days so it isn't noise.

**The pace projection is deliberately simple.** "At this pace you will spend X by month end" extrapolates spending so far linearly. That's honest for steady spending (food, transport) but overstates an *overall* budget when a lump sum like rent is paid early in the month. It's shown as an estimate, rounded to whole rupees (paise would be false precision), and waits three days before appearing.

**Alerts are computed on demand.** No notifications table to keep consistent; a budget crossing its threshold shows up the next time any screen loads.

## Charts

Designed with a written method rather than by eye: ranked bars (not pies) for category comparison, one hue per series, an emphasis grey for non-categories ("Uncategorised", "Other"), a **validated** colour-blind-safe palette (blue/orange for income/expense, never red/green), icon + words for status so colour is never the only cue, tooltips, and a **Chart/Table toggle** so no value is reachable only through a chart. The one palette warning (orange is below 3:1 on white) is covered by the legend, tooltips and table view.

## Insights and export

**Recurring payments are found, not declared.** A payment counts as recurring when it has repeated **at least three times**, on a **steady schedule** (median gap of about a month or a week, with at least 70% of gaps close to it), for a **steady amount** (largest minus smallest within 25% of the average), and **hasn't lapsed**. That rule finds Netflix, rent and broadband, and deliberately ignores a variable electricity bill, a habit with a steady price but random dates, and income. Names are normalised (digits and punctuation removed) so `UPI-NETFLIX-4821` and `NETFLIX.COM 9930` group together. It's a pure function with its own tests.
*A test caught a real flaw:* I first predicted the next payment as "median gap in days later", so a bill paid on the 15th was predicted for the 16th. Monthly bills now use calendar-month arithmetic (15 Nov → 15 Dec, clamping 31 Jan → 28 Feb).

**CSV export guards against formula injection, but only for text.** A transaction description comes from a bank statement, so a cell beginning with `=`, `+`, `-` or `@` could run as a formula when the export is opened in a spreadsheet. Free text gets a leading quote. *A test caught the first version applying the same guard to the Amount column,* which turned every negative amount (`-1200.50`) into text and would have silently broken any sum. Numbers we format ourselves are now written untouched, and the export is the same query as the on-screen filters (not paginated).

## Demo mode

A public "Try the demo" button creates a **throwaway user** (`is_demo = true`) pre-filled with three months of realistic data, so a visitor needs no sign-up and never sees anyone else's data. A repeating job deletes demo users older than 24 hours; the cascade removes everything they own. Sample data loads **only into an account with no accounts**, so it can never mix into real records. It is off unless `DEMO_ENABLED=true`. The data generator is a pure, seeded function: deterministic and unit-tested.

## Code structure

**Layered folders** (`controllers/`, `services/`, `entities/`, …) rather than feature folders: a deliberate preference, documented in the backend README. **Pure functions for the logic that matters** (rule engine, CSV/amount/date parser, budget maths, period helpers, demo data) are tested exhaustively without a database; the framework code around them stays thin.

## Testing, and what the tests taught

- **Unit tests** cover the pure logic; **e2e tests run against real Postgres and Redis** (no mocks), including a user-isolation case for every resource; **Playwright** drives the real UI for the main journeys. CI enforces a coverage floor.
- *Tests that found real bugs:* the stale `category_source` (above); the `ioredis` ESM dependency.
- *More bugs the tests caught:* the CSV export escaping numbers (above); the next-payment prediction being a day off (above); and a rate limit that was too tight (below).
- **Rate limits are chosen per route.** Login, register and the demo sign-in are tight (guessing is the attack). `/auth/refresh` is **generous**: it needs a valid secret cookie and fires on every page load, so a strict per-IP limit would lock out everyone behind one office or school address. The browser tests found this: a run that reloaded pages often hit the old 10-per-minute limit and was bounced to the login screen.
- **Chart animation is off.** Recharts draws marks in over a second via JavaScript. It's decorative, it ignores reduced-motion preferences, and it made the first README screenshots show empty charts, so it's disabled.
- *Test-side lessons:* modules that read the environment at import time need env stubs set **before** importing them; a fixture dated in the "current month" collides with live data (use fixed past months); Vite refuses a second dev server per project unless told otherwise; rate limits meant for production show up in test volume; accessible names that include hint text make `getByLabel('Password')` match the "Show password" button too; the URL changes about 300 ms before a new page renders, so a test must wait for the destination heading, not the URL; `user-event` matches `<option>` HTML, so `Food &amp; Dining` needs selecting by value.
