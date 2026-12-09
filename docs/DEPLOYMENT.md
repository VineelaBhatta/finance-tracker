# Deployment

> **Status:** the Dockerfiles and compose file below were written carefully but **have not been run** (no Docker was available where they were authored). Treat the first `docker compose up --build` as the real test, and expect to fix small things. The application itself (backend, frontend, migrations) is fully tested.

## Option A: everything in Docker (any host with Docker)

```bash
cp .env.example .env     # set POSTGRES_PASSWORD, JWT_ACCESS_SECRET, JWT_REFRESH_SECRET (openssl rand -hex 32)
docker compose up --build
# open http://localhost:8080
```

- `frontend` is nginx serving the built SPA and proxying `/api/*` to the backend, so the browser sees **one origin**: no CORS, and the refresh cookie is first-party.
- `backend` runs pending migrations on start (`docker-entrypoint.sh`), then the API.
- Set `DEMO_ENABLED=false` in `.env` for a private instance.
- Put it behind HTTPS (Caddy, Traefik, a cloud load balancer) and then set `COOKIE_SECURE` to `true` (or remove the line) in `docker-compose.yml`.

## Option B: managed hosting (frontend and backend separate)

Any host that runs a Docker or Node web service plus Postgres and Redis works (for example Render, Railway or Fly.io for the backend; Vercel, Netlify or Cloudflare Pages for the static frontend).

### Backend (container built from `backend/Dockerfile`)
Create a managed **PostgreSQL** and a managed **Redis**, then set:

| Variable | Value |
|---|---|
| `NODE_ENV` | `production` |
| `POSTGRES_HOST/PORT/USER/PASSWORD/DB` | from the managed database |
| `REDIS_HOST`, `REDIS_PORT` | from the managed Redis (if it requires TLS or a password, you will need a small change to the Redis connection in `app.module.ts`) |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` | two different random strings, 32+ characters |
| `CORS_ORIGIN` | your frontend's exact origin, e.g. `https://finance.example.com` |
| `TRUST_PROXY` | `1` (so rate limits see real visitor IPs) |
| `DEMO_ENABLED` | `true` for a public demo, otherwise `false` |

Migrations run automatically at container start.

### Frontend (static build)
Build with `VITE_API_URL` set, then publish `frontend/dist`. Two ways to connect it to the API:

1. **Same-origin (recommended).** Have the host rewrite `/api/*` to the backend (nginx here; `rewrites` in `vercel.json`; `_redirects` on Netlify), build with `VITE_API_URL=/api`, and set the backend's `COOKIE_PATH=/api/auth`. The refresh cookie then stays first-party.
2. **Cross-site.** Build with `VITE_API_URL=https://api.example.com`, and set the backend's `COOKIE_SAMESITE=none` and `COOKIE_SECURE=true` (HTTPS is mandatory). Browsers that block third-party cookies will break sign-in-persistence, which is why option 1 is preferred.

### After deploying
1. `GET /health` returns `status: ok` with the database `up`.
2. Register, add a transaction, reload: you stay signed in.
3. Upload a small CSV and watch it finish (this proves Redis and the worker).
4. If `DEMO_ENABLED=true`, "Try the demo" appears on the login page and creates sample data.

## What is safe to publish
Never commit a `.env` (it is git-ignored) or real bank statements (`uploads/`, `*.csv` statements are ignored). The CI workflow uses throwaway secrets for a disposable database only.
