# Personal Finance Tracker

Full-stack personal finance app: import bank statements (CSV), auto-categorise transactions with rules, and view spending dashboards and budgets.

**Stack:** React 19 + TypeScript (Vite, Tailwind, TanStack Query, Recharts) · Node.js 20 + NestJS 12 · PostgreSQL + TypeORM · Redis/BullMQ (from Phase 4) · GitHub Actions

## Repository layout
```
backend/    NestJS REST API        (see backend/README.md)
frontend/   React single-page app  (see frontend/README.md)
```

## Run locally
Prerequisites: Node 20 (see `.nvmrc`), PostgreSQL 16+ and Redis 7+ (Postgres.app and a local `redis-server`, or `docker compose up -d` from `backend/` for both). Redis runs the background import jobs.

```bash
# 1. Backend
cd backend
cp .env.example .env              # set the DB password and two JWT secrets (32+ chars)
npm install
npm run migration:run             # create the database tables
npm run start:dev                 # http://localhost:4000/health

# 2. Frontend (second terminal)
cd frontend
cp .env.example .env              # optional, defaults to http://localhost:4000
npm install
npm run dev                       # http://localhost:5173
```

## Features so far
- Register, login, logout with short-lived JWT access tokens and rotating, revocable refresh tokens (httpOnly cookie, reuse detection)
- Argon2 password hashing, rate-limited auth endpoints, private-by-default API
- Accounts (bank, cash, credit card) with computed balances and archiving
- Transactions with filters, search and pagination; money stored as integer minor units
- Categories (13 defaults per user) and rules ("description contains swiggy → Food") with priorities; new transactions are auto-categorised
- Manual categories are never overwritten by rules; bulk categorise, apply-rules and category filters
- Statement import: upload a bank CSV, map columns with a live preview, import in the background (BullMQ + Redis), skip duplicates automatically, roll back any import
- Dashboard: income, spending and savings with change vs the previous period, spending by category, biggest expenses, 12-month income vs expense, net worth over time; every chart has a table view
- Budgets: a monthly limit per category or overall, progress with a pace projection, alerts at a chosen threshold (dashboard banner and sidebar badge)
- Per-user data isolation, covered by e2e tests

## Roadmap
- [x] Phase 0: Setup and foundation
- [x] Phase 1: Auth and users
- [x] Phase 2: Accounts and transactions
- [x] Phase 3: Categories and rules
- [x] Phase 4: Statement import
- [x] Phase 5: Dashboard and analytics
- [x] Phase 6: Budgets and alerts
- [ ] Phase 7: Testing and quality
- [ ] Phase 8: Deploy and polish
- [ ] Phase 9: Extras

## Design decisions
Money is stored as **integer minor units** (paise/cents), never floats. See `backend/docs/decisions.md`.
