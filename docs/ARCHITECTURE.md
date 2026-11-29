# NAVORA — Architecture Documentation

## System Architecture

NAVORA is structured as a monorepo containing three primary concerns:
1. **Frontend** — React SPA served by Vite (dev) or Nginx (prod)
2. **Backend** — Express.js REST API + Socket.IO server
3. **Database** — PostgreSQL 16 with PostGIS extension

---

## Request Flow

```
Browser
  │
  ▼
React SPA (port 5173)
  │── REST API calls → Axios → GET/POST/PUT /api/v1/*
  │── WebSocket → Socket.IO Client → Real-time events
  │
  ▼
Express Server (port 8000)
  │── Routes → Controllers → Services → Repositories
  │── Socket.IO → Namespaces → Event handlers
  │── JWT Middleware → Authentication check
  │── Zod Middleware → Request validation
  │
  ▼
PostgreSQL (port 5432)
  │── Prisma Client → Type-safe queries
  │── PostGIS → Geospatial operations
  │── Migrations → Schema versioning
```

---

## Backend Layer Responsibilities

| Layer | File location | Responsibility |
|---|---|---|
| Routes | `src/routes/` | URL mapping, middleware attachment |
| Controllers | `src/controllers/` | HTTP request/response handling |
| Services | `src/services/` | Business logic, orchestration |
| Repositories | `src/repositories/` | Data access patterns (Prisma) |
| Middleware | `src/middleware/` | Auth, validation, error handling |
| Validators | `src/validators/` | Zod schemas for input validation |
| Sockets | `src/sockets/` | Socket.IO event handlers |
| Config | `src/config/` | Env validation, DB client singleton |
| Utils | `src/utils/` | Logger, response helpers |

**Rule:** Business logic never lives in controllers. Controllers only handle HTTP concerns.

---

## Authentication Flow

```
POST /api/v1/auth/login
  ├── Zod validates email + password
  ├── Prisma fetches user by email
  ├── Argon2 verifies password (constant-time)
  ├── JWT signed with HS256 (15m expiry)
  └── Returns { user, accessToken }

Frontend stores token in localStorage
Axios interceptor attaches Bearer token to every request
Middleware verifies token on protected routes
req.user populated with { id, organizationId, email, role }
```

---

## Real-time Architecture (Phase 4)

```
GPS Simulator (backend service)
  │── Emits location updates every 5s
  │── Stores to vehicle_locations table
  │── Broadcasts to Socket.IO org room

Socket.IO Server
  │── Namespace: / (default)
  │── Room: org:{organizationId} (org-scoped)
  │── Event: vehicle:location → { vehicleId, lat, lng, speed }
  │── Event: order:status → { orderId, status }
  │── Event: dispatch:update → { dispatchId, status }

React Frontend
  │── Socket.IO client connects on app load
  │── Joins org room after authentication
  │── Updates React Query cache on events
  │── Leaflet map re-renders vehicle markers
```

---

## Database Design Principles

1. **UUID primary keys** — globally unique, safer than sequential integers for APIs
2. **Soft deletes via isActive** — preserve history for audit and analytics
3. **Timestamps** — all tables have `createdAt` and `updatedAt`
4. **Indexes** — on all foreign keys and frequently filtered columns
5. **Enums** — strict type safety for status and role fields
6. **AuditLog** — immutable record of all significant actions
7. **Multi-org** — `organizationId` on all business entities

---

## Security Considerations

- Passwords hashed with Argon2id (memory-hard, resistant to GPU attacks)
- JWT access tokens expire in 15 minutes
- Role-based access control enforced server-side
- Zod validation on all API inputs
- Helmet.js HTTP security headers
- CORS restricted to known frontend origin
- AI API keys stored server-side only
- No sensitive data in JWT payload (only user ID, org ID, role)

---

## Deployment Architecture (Phase 6 target)

```
                    ┌─────────────────┐
                    │   Load Balancer  │
                    └────────┬────────┘
                             │
              ┌──────────────┴──────────────┐
              │                             │
    ┌─────────▼──────────┐       ┌──────────▼──────────┐
    │  Frontend (Nginx)   │       │   Backend (Node.js)  │
    │  React SPA + CDN   │       │   Multiple instances │
    └────────────────────┘       └──────────┬──────────┘
                                            │
                              ┌─────────────▼─────────────┐
                              │   PostgreSQL (Primary)      │
                              │   + PostGIS extension       │
                              │   + Read replica            │
                              └────────────────────────────┘
```
