# Finance Tracker: Backend

REST API for a personal finance tracker: accounts, transactions, categorisation rules, CSV statement import, budgets and dashboard analytics.

Frontend repo: `finance-tracker-frontend`

**Stack:** Node.js 20 · NestJS 12 · TypeORM · PostgreSQL · Redis/BullMQ (from Phase 4) · Vitest · GitHub Actions

## Getting started
```bash
cp .env.example .env          # fill in secrets
# Postgres: Postgres.app (create DB + role from .env) or `docker compose up -d`
npm install
npm run start:dev             # http://localhost:4000/health
```

## Scripts
| Command | Purpose |
|---|---|
| `npm run start:dev` | Dev server with watch |
| `npm run build` | Compile |
| `npm run lint` | oxlint |
| `npm test` | Unit tests |
| `npm run test:e2e` | E2E tests (needs a running Postgres) |

## Design decisions
See [docs/decisions.md](docs/decisions.md). Money is stored as **integer minor units**, never floats.

## Roadmap
- [x] Phase 0: Setup and foundation
- [ ] Phase 1: Auth and users
- [ ] Phase 2: Accounts and transactions
- [ ] Phase 3: Categories and rules
- [ ] Phase 4: Statement import
- [ ] Phase 5: Dashboard and analytics
- [ ] Phase 6: Budgets and alerts
