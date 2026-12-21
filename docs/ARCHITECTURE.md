# NAVORA Architecture

```
React SPA (Vite) ── REST /api/v1 ──▶ Express API ── Prisma ──▶ PostgreSQL
        ▲                               │  │
        └────────── Socket.IO ──────────┘  ├──▶ OSRM (routing)
                                           └──▶ Gemini (copilot, optional)
```

## Layout

| Path | Contents |
|---|---|
| `backend/src/routes` | Endpoints, Zod validation, role checks |
| `backend/src/services` | Dispatch, matching, routing, simulation, calendar, notifications, copilot |
| `backend/src/middleware` | Authentication, errors, logging |
| `backend/prisma` | Schema, migrations, seed |
| `frontend/src` | `pages`, `components`, `hooks`, `services`, `types`, `styles` |

Simple resources query Prisma directly from their route; logic shared between callers lives in services. Only authentication has a separate controller and validator file.

## Key decisions

- **Dispatch is deterministic.** Eligibility and scoring are TypeScript. The AI may suggest, but the backend validates every assignment again.
- **No double booking.** Assignment runs in a transaction with conditional updates, so only one of two simultaneous claims succeeds.
- **Simulated GPS is computed from time.** Position follows from the route and its start time. No location history is written, which keeps the database small. Simulated time runs `SIM_SPEEDUP` (default 10) times faster than real time.
- **Derived calendar entries.** Deliveries, dispatches and maintenance are read from their records, not copied into the calendar.
- **One server process.** The simulator runs inside the API, so running several instances would need it moved to a single worker.

## Real time

Sockets authenticate with the JWT and join only their organization's room. Events: `vehicle:location`, `dispatch:changed`, `notification`. The web app listens to the first two on the Live Fleet page. Elsewhere it polls (dashboard and notifications every 30 seconds).

## Security

Argon2 password hashing, short-lived JWT access tokens (stored in the browser's localStorage), server-side roles (`ADMIN`, `OPERATIONS_MANAGER`, `DISPATCHER`, `VIEWER`), Zod on inputs, Helmet, CORS limited to the web origin, rate limit on authentication, secrets only on the backend, audit log for changes.

## What-if simulator
`simulationService.ts` compares candidate assignments without writing anything and reuses the dispatch eligibility pool and scoring. Approval goes through `assignOrder`, which validates again. See [WHAT_IF_SIMULATOR.md](WHAT_IF_SIMULATOR.md).
