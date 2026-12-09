# Architecture

## System overview

```mermaid
flowchart LR
  user([Browser])
  subgraph web["Frontend (React SPA)"]
    spa["React 19 · TanStack Query · Recharts"]
  end
  subgraph api["Backend (NestJS)"]
    http["REST controllers<br/>+ JWT guard"]
    svc["Services<br/>(business logic)"]
    worker["BullMQ worker<br/>(import jobs, cleanup)"]
  end
  pg[("PostgreSQL<br/>TypeORM + migrations")]
  redis[("Redis<br/>job queues")]

  user --> spa -->|"HTTPS · Bearer access token<br/>httpOnly refresh cookie"| http
  http --> svc --> pg
  svc -->|enqueue| redis
  redis --> worker --> pg
```

- **Layered backend.** `controllers/` handle HTTP only, `services/` hold the business rules, `entities/` map tables, `dto/` validate input, `guards/` and `decorators/` handle auth, `modules/` wire it together, `processors/` run background jobs.
- **Everything is private by default.** A global JWT guard protects every route; public routes opt out with `@Public()`. Every query is also scoped by `user_id`, and another user's row answers **404** (never 403) so existence isn't revealed.
- **Derived data is computed, not stored.** Account balances, dashboard totals, budget progress and alerts are calculated from transactions on demand, so they can never drift out of sync.

## Data model

```mermaid
erDiagram
  users ||--o{ accounts : owns
  users ||--o{ transactions : owns
  users ||--o{ categories : owns
  users ||--o{ rules : owns
  users ||--o{ budgets : owns
  users ||--o{ imports : owns
  users ||--o{ refresh_tokens : has
  accounts ||--o{ transactions : holds
  accounts ||--o{ imports : "imported into"
  categories ||--o{ transactions : labels
  categories ||--o{ rules : "target of"
  categories ||--o{ budgets : limits
  imports ||--o{ transactions : created

  users { uuid id PK; text email UK; text password_hash; bool is_demo }
  accounts { uuid id PK; text name; enum type; char3 currency; bigint opening_balance; timestamptz archived_at }
  transactions { uuid id PK; date date; bigint amount "signed minor units"; text description; enum category_source "manual or rule"; text dedupe_hash }
  categories { uuid id PK; text name; enum type; text color }
  rules { uuid id PK; enum match_type; text pattern; int priority }
  budgets { uuid id PK; char3 currency; bigint amount; int alert_threshold }
  imports { uuid id PK; enum status; int total_rows; int imported_count; int duplicate_count; jsonb errors }
  refresh_tokens { uuid id PK; text token_hash UK; timestamptz expires_at; timestamptz revoked_at }
```

Notable constraints:

| Constraint | Why |
|---|---|
| `amount` and balances are `bigint` **minor units** | Floats can't represent 0.1 exactly. `19.99` is stored as `1999`. |
| `UNIQUE (account_id, dedupe_hash) WHERE dedupe_hash IS NOT NULL` | The database itself guarantees a statement row is imported once per account. Manual rows have no hash and are never blocked. |
| Two partial unique indexes on `budgets` | One budget per category per currency, and one *overall* budget (`category_id IS NULL`) per currency. A plain unique index can't do this because NULLs never compare equal. |
| `ON DELETE CASCADE` users → everything | Deleting a user (or an expired demo user) removes all of their data. |
| `ON DELETE SET NULL` category → transactions | Deleting a category never deletes financial records; they become uncategorised. |

## Authentication

```mermaid
sequenceDiagram
  participant B as Browser
  participant A as API
  participant D as Postgres
  B->>A: POST /auth/login {email, password}
  A->>D: find user, verify argon2 hash
  A->>D: store HMAC(refresh token)
  A-->>B: access JWT (15 min, in body) + refresh token (httpOnly cookie)
  B->>A: GET /transactions  Authorization: Bearer <access>
  A-->>B: 200 (signature checked, no DB lookup)
  Note over B,A: 15 minutes later the access token expires
  B->>A: GET /transactions → 401
  B->>A: POST /auth/refresh (cookie sent automatically)
  A->>D: token found, not revoked → revoke it, issue a new pair
  A-->>B: new access JWT + new refresh cookie
  B->>A: retry GET /transactions → 200
  Note over A,D: A revoked token presented again = theft suspected, so every session of that user is revoked
```

The access token lives only in JavaScript memory (so XSS can't read persistent storage); the refresh token is an httpOnly cookie scoped to the auth path (so scripts can't read it and it is only sent where needed). A reload restores the session by calling `/auth/refresh`. The frontend shares **one** in-flight refresh between callers, because refresh tokens are single-use.

## Statement import pipeline

```mermaid
sequenceDiagram
  participant U as User (browser)
  participant A as API
  participant R as Redis (BullMQ)
  participant W as Worker
  participant D as Postgres
  U->>A: POST /imports/preview (CSV + account)
  A-->>U: headers, suggested column mapping, first rows
  U->>A: POST /imports/preview (CSV + chosen mapping)
  A-->>U: how rows will be parsed, which are rejected (nothing saved)
  U->>A: POST /imports (CSV + mapping)
  A->>D: create import (pending), store file
  A->>R: enqueue job
  A-->>U: 202 Accepted
  R->>W: job
  W->>W: parse rows → hash each row → categorise with the rule engine
  W->>D: ONE transaction: INSERT … ON CONFLICT DO NOTHING (skips duplicates)
  W->>D: mark completed, store counts and first 100 errors
  W->>W: delete the uploaded file
  U->>A: GET /imports (polling) → "Completed: 8 imported, 0 duplicates"
  U->>A: POST /imports/:id/rollback → deletes exactly that import's rows
```

- **Idempotent and atomic.** All inserts run in one database transaction, so an import lands completely or not at all, and re-running a file is safe.
- **Duplicate detection** hashes `account | date | amount | normalised description | occurrence number`. The occurrence number keeps two genuinely identical purchases on one day (two ₹120 coffees) distinct, while re-uploading the same file reproduces the same hashes.
- **The same rule engine** (`rule-engine.ts`, a pure function) categorises manual entries, imports, "apply rules" and the demo data.

## Frontend structure

```
src/
  api/          typed fetch wrappers; client.ts holds the in-memory token and the single-flight refresh
  components/   reusable UI (forms, modals, meters); components/dashboard/ for charts
  context/      AuthContext
  hooks/        useAuth, useCategories, useBudgetAlerts, useDemoStatus, useDebounce
  lib/          pure helpers: money (integer maths only), periods, formatting, chart tokens
  pages/        one component per route
```

Server state is managed by TanStack Query; mutations invalidate the related queries (for example, adding a transaction refreshes balances, dashboard figures and budget alerts).
