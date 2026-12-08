# Frontend

React app for a personal finance tracker: import statements, categorise transactions, view spending dashboards and budgets.

Backend: [`../backend`](../backend)

**Stack:** React 19 · TypeScript · Vite · Tailwind CSS 4 · TanStack Query · React Router · Recharts · GitHub Actions

## Getting started
```bash
cp .env.example .env          # VITE_API_URL, defaults to http://localhost:4000
npm install
npm run dev                   # http://localhost:5173
```

## Scripts
| Command | Purpose |
|---|---|
| `npm run dev` | Dev server |
| `npm run build` | Type-check and build |
| `npm run lint` | oxlint |
| `npm test` | Unit tests (money helpers) |
