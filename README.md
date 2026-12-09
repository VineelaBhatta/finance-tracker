# Personal Finance Tracker

[![CI](https://github.com/VineelaBhatta/finance-tracker/actions/workflows/ci.yml/badge.svg)](https://github.com/VineelaBhatta/finance-tracker/actions/workflows/ci.yml)

A full-stack personal finance app: track accounts and transactions, **import bank statements** (CSV) in the background, **auto-categorise** with rules, see **dashboards**, set **budgets** with alerts, and spot **recurring payments**.

> **Try it in a minute:** run it (below) and click **“Try the demo with sample data”** on the login page, or load sample data into your own empty account. No sign-up, no bank data needed.
>
> **Live demo:** _add your deployed URL here once published (see [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md))._

![Dashboard](docs/screenshots/02-dashboard.png)

<table>
  <tr>
    <td><img src="docs/screenshots/04-transactions.png" alt="Transactions with categories and filters"><br><sub>Transactions: filters, search, bulk categorise, CSV export</sub></td>
    <td><img src="docs/screenshots/06-budgets.png" alt="Budgets with progress meters"><br><sub>Budgets: progress, alert thresholds, month-end pace</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/07-import-wizard.png" alt="Statement import wizard with live preview"><br><sub>Statement import: column mapping with a live preview</sub></td>
    <td><img src="docs/screenshots/05-categories-rules.png" alt="Categories and rules"><br><sub>Categories and rules that categorise automatically</sub></td>
  </tr>
</table>

## Highlights

- **Money is exact.** Amounts are stored as integer minor units (paise/cents), never floats. The browser parses typed amounts with integer arithmetic only. `19.99` is `1999`, always.
- **Statement import that survives re-uploads.** A background job (BullMQ on Redis) parses a CSV, categorises each row, and inserts everything in **one database transaction**. Duplicate detection is enforced by a unique index, so importing the same file twice adds nothing, while two genuinely identical purchases on one day are both kept. Every import can be rolled back.
- **Rules that never fight you.** “Description contains *swiggy* → Food” categorises new and imported transactions. A category you chose yourself is never overwritten.
- **Derived data is computed, never stored.** Balances, dashboard figures, budget progress and alerts are calculated from transactions on demand, so they can't drift out of sync.
- **Security by design.** Short-lived access tokens kept in memory, rotating revocable refresh tokens in an httpOnly cookie with reuse detection, argon2 password hashing, rate limiting, security headers, private-by-default routes, and per-user isolation covered by tests (other users' data answers 404).
- **Accessible charts, built by a method.** Ranked bars instead of pies, a colour-blind-validated palette, status shown with icon *and* words, tooltips, and a Chart/Table toggle so no number is reachable only through a chart.
- **Tested the way it runs.** Unit tests for the pure logic, end-to-end tests against real Postgres and Redis, and Playwright tests driving the real UI. CI enforces coverage floors and proves migrations work on an empty database.

## Features

| Area | What it does |
|---|---|
| Accounts | Bank, cash and credit-card accounts with computed balances; archive instead of delete |
| Transactions | Search, filters, pagination, bulk categorise, edit, delete, **CSV export** (spreadsheet-formula safe) |
| Categories & rules | 13 starter categories; `contains` / `starts with` rules with priorities; apply rules to existing data |
| Statement import | Upload CSV → map columns (auto-suggested) → live preview → background import → history with per-row errors and rollback |
| Dashboard | Income / spent / saved with change vs the previous period, spending by category, biggest expenses, 12-month income vs expense, net worth, **recurring payments** |
| Budgets | Monthly limit per category or overall, alert threshold, progress meter, month-end pace projection, banner and sidebar badge |
| Demo mode | One-click throwaway account with three months of realistic sample data |

## Tech stack

| Layer | Choice |
|---|---|
| Frontend | React 19, TypeScript, Vite, Tailwind CSS 4, TanStack Query, React Router, Recharts |
| Backend | Node.js 20, NestJS 12, TypeORM, class-validator |
| Data | PostgreSQL 16 (migrations, partial unique indexes), Redis 7 |
| Jobs | BullMQ (statement import, demo cleanup) |
| Quality | Vitest, Testing Library, Playwright, oxlint, GitHub Actions |
| Ops | Docker (multi-stage images), nginx, docker compose |

## Architecture

```mermaid
flowchart LR
  user([Browser]) --> spa["React SPA"]
  spa -->|"Bearer token + httpOnly cookie"| api["NestJS API"]
  api --> pg[("PostgreSQL")]
  api -->|enqueue| redis[("Redis")]
  redis --> worker["BullMQ worker"] --> pg
```

Diagrams for the data model, the auth/refresh flow and the import pipeline are in **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)**. The reasoning behind the key choices, and the bugs the tests caught, are in **[docs/DECISIONS.md](docs/DECISIONS.md)**.

## Getting started

Prerequisites: **Node 20** (see `.nvmrc`), **PostgreSQL 16+** and **Redis 7+**.

```bash
# 1. Backend
cd backend
cp .env.example .env        # set the DB password and two JWT secrets (32+ chars); set DEMO_ENABLED=true for the demo button
npm install
npm run migration:run       # create the tables
npm run start:dev           # http://localhost:4000/health

# 2. Frontend (second terminal)
cd frontend
npm install
npm run dev                 # http://localhost:5173
```

**With Docker** (starts Postgres, Redis, the API and the site together):

```bash
cp .env.example .env        # set POSTGRES_PASSWORD and the two JWT secrets
docker compose up --build   # http://localhost:8080
```
> The Docker setup has not been run yet (no Docker was available when it was written), so expect to fix small things on first use. See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md), which also covers hosting.

## Testing

| Suite | Command | What it covers |
|---|---|---|
| Backend unit | `cd backend && npm test` | rule engine, CSV parser, budget maths, period helpers, recurring detection, CSV export, demo data |
| Backend e2e | `cd backend && npm run test:e2e:cov` | every endpoint against real Postgres and Redis, including cross-user isolation; coverage floor enforced |
| Frontend | `cd frontend && npm run test:cov` | money maths, period helpers, forms and components |
| Browser | `cd e2e && npx playwright test` | sign-up → track money → dashboard, import → duplicates → rollback, rules → budgets → alerts, demo mode, CSV export |

**Current results:** 79 backend unit tests, 128 backend end-to-end tests (96% line coverage), 55 frontend tests, and 9 browser tests, all passing.

`npm run check` in `backend/` and `frontend/` runs lint, tests and a production build. CI runs all of the above, applies every migration to an empty database, and verifies the migrations match the entities.

## Project structure

```
backend/    NestJS API: controllers/ services/ entities/ dto/ guards/ decorators/ modules/ processors/ migrations/
frontend/   React app:  api/ components/ context/ hooks/ lib/ pages/
e2e/        Playwright browser tests
docs/       ARCHITECTURE.md  DECISIONS.md  API.md  DEPLOYMENT.md  screenshots/
```

## Documentation

- [Architecture and diagrams](docs/ARCHITECTURE.md)
- [Challenges and decisions](docs/DECISIONS.md)
- [API reference](docs/API.md)
- [Deployment guide](docs/DEPLOYMENT.md)

## Status and roadmap

All planned MVP phases are complete (auth, accounts and transactions, categories and rules, statement import, dashboard, budgets), plus testing, demo mode, containerisation, CSV export and recurring-payment detection.

Not built: AI categorisation fallback and natural-language search (needs an LLM API key), PDF statement import, savings goals, currency conversion, dark mode, email or push alerts. A live deployment still needs to be published (see the deployment guide).

Never commit real bank statements. `uploads/`, `.env` files and statement CSVs are git-ignored.
