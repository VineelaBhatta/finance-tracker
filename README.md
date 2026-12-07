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

## Project structure
```
src/
  controllers/   HTTP layer: routes only, no business logic
  services/      business logic
  entities/      TypeORM entities (database tables)
  dto/           request validation classes
  guards/        request guards (JWT auth)
  decorators/    custom decorators (@Public, @CurrentUser)
  modules/       Nest module wiring, one per feature
  config/        env validation
  migrations/    database schema history
test/            e2e tests (unit tests sit next to the code as *.spec.ts)
```
New feature = one file in each folder (e.g. `accounts.controller.ts`, `accounts.service.ts`, `account.entity.ts`, `accounts.module.ts`).

## Design decisions
See [docs/decisions.md](docs/decisions.md). Money is stored as **integer minor units**, never floats.

## Roadmap
- [x] Phase 0: Setup and foundation
- [x] Phase 1: Auth and users
- [ ] Phase 2: Accounts and transactions
- [ ] Phase 3: Categories and rules
- [ ] Phase 4: Statement import
- [ ] Phase 5: Dashboard and analytics
- [ ] Phase 6: Budgets and alerts
