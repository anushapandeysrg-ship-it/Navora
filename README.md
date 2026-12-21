# NAVORA: Fleet Dispatch and Real-Time Operations

> **Intelligence in Every Move.**

A full-stack fleet operations platform for a delivery business, with Bengaluru demo data. Dispatchers take orders, get ranked driver recommendations, watch vehicles move on a live map and act on alerts.

GPS positions are **simulated** from each route. No real devices or live traffic data are involved.

## Features

| Area | What it does |
|---|---|
| Dashboard and analytics | Fleet, order and on-time figures from the database, refreshed every 30 seconds |
| Orders, drivers, vehicles | Create, edit, search and filter; order status history; maintenance records |
| Dispatch | Deterministic scoring (distance, track record, capacity, deadline), manual override, reassignment |
| Routes | Road routes from OSRM (straight-line estimate if unreachable), shown on Live Fleet with a recent-routes table |
| Live fleet | Leaflet map, Socket.IO updates, start and stop of the simulation |
| Operations calendar | Month, week and day views; deliveries, dispatches and maintenance appear automatically |
| Maintenance | Vehicle service due dates and history |
| Notification center | Alerts from real events, linked to the order, driver or vehicle |
| AI copilot | Google Gemini with tool calling; changes need explicit confirmation and are audit logged |
| Security | JWT, Argon2, server-side roles, Zod validation, per-organization data scoping |

## Stack

React 18, TypeScript, Vite, Tailwind, TanStack Query, Leaflet, Recharts · Express, Prisma, Socket.IO, Zod · PostgreSQL 16 (PostGIS image) · Vitest, Testing Library, Supertest

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and [docs/WHAT_IF_SIMULATOR.md](docs/WHAT_IF_SIMULATOR.md), [docs/DELIVERY_RISK_ENGINE.md](docs/DELIVERY_RISK_ENGINE.md), [docs/EXPLAINABLE_DISPATCH.md](docs/EXPLAINABLE_DISPATCH.md), [docs/SMART_DELIVERY_BATCHING.md](docs/SMART_DELIVERY_BATCHING.md), [docs/API_DOCUMENTATION.md](docs/API_DOCUMENTATION.md), [docs/DATABASE_SCHEMA.md](docs/DATABASE_SCHEMA.md).

## Run locally

Needs Node.js 20 or newer and Docker.

```bash
# 1. Database (set POSTGRES_PORT if 5432 is taken)
docker compose up -d postgres

# 2. Backend: create backend/.env with
#    DATABASE_URL=postgresql://navora_user:navora_dev_password@localhost:5432/navora_db
#    JWT_SECRET=<at least 32 random characters>
cd backend
npm install
npx prisma migrate deploy
npm run db:seed
npm run dev            # http://localhost:8000

# 3. Frontend, in another terminal
cd frontend
npm install
npm run dev            # http://localhost:5173
```

Demo logins (password `Password123`): `admin@navorademo.com`, `manager@navorademo.com`, `dispatcher@navorademo.com`.

### Run everything in Docker

```bash
cp .env.example .env   # set JWT_SECRET
docker compose up --build -d
docker exec navora_backend npx prisma migrate deploy
docker exec navora_backend npx tsx prisma/seed.ts
```

This builds two extra images and uses ports 5173, 8000 and 5432. It has not been re-verified since the operations modules were added.

### AI copilot (optional)

Put `AI_PROVIDER=google` and `AI_API_KEY=...` in the root `.env`. Only the backend reads the key. Everything else works without it.

## Tests

```bash
npm run type-check
npm test               # unit and component tests
npm run build
(cd backend && npm run lint:check)
(cd frontend && npm run lint:check)
```

The database integration tests are skipped unless you give them a disposable database:

```bash
docker exec navora_postgres psql -U navora_user -d navora_db -c "create database navora_test"
cd backend
export TEST_DATABASE_URL=postgresql://navora_user:navora_dev_password@localhost:5432/navora_test
DATABASE_URL=$TEST_DATABASE_URL npx prisma migrate deploy
npm test
```

## Deployment

The repository includes [render.yaml](render.yaml) for the API and [frontend/vercel.json](frontend/vercel.json) for the web app, with an external PostgreSQL. Not deployed yet.
