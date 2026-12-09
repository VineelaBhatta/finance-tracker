# API reference

Base URL: `http://localhost:4000` (or `/api` behind the bundled nginx). JSON in, JSON out. Everything needs `Authorization: Bearer <access token>` except routes marked **public**. Amounts are **integer minor units** (paise/cents); dates are `YYYY-MM-DD`. Another user's resource always answers **404**. Validation failures answer **400** with a message list; rate-limited routes answer **429**.

## Auth
| Method | Path | Notes |
|---|---|---|
| POST | `/auth/register` | public. `{email, password(8+)}` → `{accessToken, user}` + refresh cookie |
| POST | `/auth/login` | public. Same shape; wrong email and wrong password look identical |
| POST | `/auth/refresh` | public. Uses the cookie; rotates it; reuse of an old token revokes all sessions |
| POST | `/auth/logout` | public. Revokes the cookie's token |
| POST | `/auth/demo` | public, only if `DEMO_ENABLED`. Throwaway account with sample data |
| GET | `/me` | current user |
| GET | `/health` | public. Server and database status |

## Accounts
| Method | Path | Notes |
|---|---|---|
| GET | `/accounts?includeArchived=` | with computed `balance` |
| GET / POST | `/accounts/:id`, `/accounts` | create `{name, type: bank\|cash\|credit_card, currency, openingBalance}` |
| PATCH | `/accounts/:id` | name, type, openingBalance (currency is fixed) |
| POST | `/accounts/:id/archive`, `/unarchive` | accounts are archived, never deleted |

## Transactions
| Method | Path | Notes |
|---|---|---|
| GET | `/transactions` | filters: `accountId, categoryId, uncategorized, from, to, q, page, pageSize(≤100)` → `{items, total, page, pageSize}` |
| POST | `/transactions` | `{accountId, date, amount (signed, ≠0), description, notes?, categoryId?}`. Omit `categoryId` to let rules choose |
| PATCH / DELETE | `/transactions/:id` | `categoryId: null` hands control back to the rules |
| POST | `/transactions/bulk-categorize` | `{transactionIds(1-500), categoryId\|null}` |
| POST | `/transactions/apply-rules` | re-runs rules on uncategorised or rule-set rows; never touches manual ones |

## Categories and rules
| Method | Path | Notes |
|---|---|---|
| GET / POST | `/categories` | list includes `transactionCount, ruleCount, budgetCount` (delete impact) |
| PATCH / DELETE | `/categories/:id` | delete removes its rules and budgets and uncategorises its transactions |
| GET / POST | `/rules` | `{categoryId, matchType: contains\|starts_with, pattern, priority}`; lowest priority number wins |
| PATCH / DELETE | `/rules/:id` | |

## Statement import
| Method | Path | Notes |
|---|---|---|
| POST | `/imports/preview` | multipart `file`, `accountId`, optional `mapping` (JSON). Returns headers, suggested mapping, parsed sample and errors; saves nothing |
| POST | `/imports` | multipart `file`, `accountId`, `mapping`. **202**; processed in the background |
| GET | `/imports`, `/imports/:id` | status `pending\|processing\|completed\|failed\|rolled_back`, counts, first 100 row errors |
| POST | `/imports/:id/rollback` | deletes exactly that import's transactions |

## Dashboard (read-only)
All take an optional `currency` (default: your oldest account's).

| Path | Params |
|---|---|
| `/dashboard/currencies` | |
| `/dashboard/summary` | `from, to` → income, expense, net, and the previous equal-length period |
| `/dashboard/spending-by-category` | `from, to` |
| `/dashboard/top-spending` | `from, to, limit(≤20)` |
| `/dashboard/monthly-trend` | `months(≤24), until` |
| `/dashboard/net-worth` | `months(≤24), until` |

## Budgets
| Method | Path | Notes |
|---|---|---|
| GET | `/budgets?month=YYYY-MM` | progress per budget: `spent, remaining, percent, status ok\|warning\|over, projected, onPaceToExceed` |
| GET | `/budgets/alerts` | budgets at or past their alert level this month |
| POST | `/budgets` | `{categoryId\|null (overall), currency, amount, alertThreshold(1-100)}` |
| PATCH / DELETE | `/budgets/:id` | amount and alert level only |

## Demo
| Method | Path | Notes |
|---|---|---|
| GET | `/demo/status` | public. `{enabled}` |
| POST | `/demo/load` | fills an account that has **no accounts yet** with sample data; otherwise 409 |
