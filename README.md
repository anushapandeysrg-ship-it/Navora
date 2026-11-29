# NAVORA — AI-Powered Fleet Dispatch & Real-Time Operations Platform

> **Intelligence in Every Move.**

NAVORA is a production-quality, full-stack fleet dispatch and real-time operations management platform built for logistics and delivery businesses. It combines a modern React dashboard, a robust Node.js API, PostgreSQL with PostGIS, and an AI Operations Copilot to help managers make faster, smarter dispatch decisions.

---

## ✨ Features

| Feature | Status |
|---|---|
| Operations Overview Dashboard | ✅ Phase 1 |
| Authentication (JWT + Argon2) | ✅ Phase 1 |
| Blush & Terracotta Design System | ✅ Phase 1 |
| Docker Development Environment | ✅ Phase 1 |
| PostgreSQL + PostGIS Database | ✅ Phase 1 |
| Prisma ORM + Migrations | ✅ Phase 1 |
| Health Check API | ✅ Phase 1 |
| Driver & Vehicle CRUD | 🔜 Phase 3 |
| Order Management | 🔜 Phase 3 |
| Real-time Fleet Map (Leaflet) | 🔜 Phase 4 |
| GPS Simulation + Socket.IO | 🔜 Phase 4 |
| Route Calculation (OSRM) | 🔜 Phase 4 |
| AI Operations Copilot | 🔜 Phase 5 |
| Analytics & Reporting | 🔜 Phase 3–5 |
| Production Deployment | 🔜 Phase 6 |

---

## 🛠 Technology Stack

### Frontend
- **React 18** + **TypeScript** (strict mode)
- **Vite** — fast dev server and bundler
- **Tailwind CSS** — utility-first styling with custom design tokens
- **React Router v7** — client-side routing
- **TanStack Query** — server state management
- **Axios** — HTTP client with interceptors
- **Leaflet / React Leaflet** — interactive fleet maps
- **Recharts** — analytics charts
- **Lucide React** — consistent icon set
- **Socket.IO Client** — real-time updates
- **react-hot-toast** — toast notifications

### Backend
- **Node.js 20** + **Express.js** + **TypeScript**
- **Prisma ORM** — type-safe database access
- **Socket.IO** — WebSocket real-time communication
- **JWT** — stateless authentication
- **Argon2** — password hashing (memory-hard)
- **Zod** — runtime validation
- **Winston** — structured logging
- **Vitest** — unit testing

### Database
- **PostgreSQL 16** with **PostGIS 3** extension
- Geospatial coordinate storage for vehicle tracking
- Full relational schema with indexes and constraints

### DevOps
- **Docker** + **Docker Compose** — containerized development
- **Multi-stage Dockerfiles** — dev/build/prod separation
- **Named volumes** — PostgreSQL data persistence
- **Health checks** — service dependency management

---

## 🏗 Architecture Overview

```
NAVORA/
├── frontend/           React + Vite + Tailwind
│   └── src/
│       ├── components/ Reusable UI components
│       ├── pages/      Route-level page components
│       ├── layouts/    App shell (sidebar, topbar)
│       ├── context/    Auth state (React Context)
│       ├── services/   API client (Axios)
│       ├── hooks/      Custom React hooks
│       ├── types/      TypeScript type definitions
│       └── styles/     Design tokens + global CSS
│
├── backend/            Express + TypeScript
│   └── src/
│       ├── routes/     HTTP route definitions
│       ├── controllers/ HTTP request handlers
│       ├── services/   Business logic
│       ├── middleware/ Auth, validation, errors
│       ├── config/     Env config, DB client
│       ├── sockets/    Socket.IO event handlers
│       ├── utils/      Logger, response helpers
│       └── validators/ Zod schemas
│
├── backend/prisma/     Database schema + migrations + seed
├── docker/             Docker init scripts
└── docs/               Architecture, API, roadmap docs
```

**Key architectural decisions:**
1. **Monorepo** — shared types and coordinated versioning
2. **Layered backend** — routes → controllers → services → repositories
3. **Singleton Prisma client** — prevents connection pool exhaustion during hot reload
4. **JWT stateless auth** — scales horizontally without shared session state
5. **Zod validation** — runtime safety at API boundaries
6. **PostGIS** — proper geospatial support for future route optimization

---

## 📋 Prerequisites

- **Node.js** ≥ 20
- **npm** ≥ 10
- **Docker** + **Docker Compose** (v2+)
- **Git**

---

## 🚀 Quick Start (Docker)

```bash
# 1. Clone the repo
git clone https://github.com/your-org/navora.git
cd navora

# 2. Set up environment variables
cp .env.example .env
# Edit .env — set a strong JWT_SECRET at minimum

# 3. Start all services
docker-compose up --build

# 4. Run database migrations
docker exec navora_backend npx prisma migrate dev --name init

# 5. Seed demo data
docker exec navora_backend npx tsx prisma/seed.ts
```

| Service | URL |
|---|---|
| Frontend | http://localhost:5173 |
| Backend API | http://localhost:8000/api/v1 |
| Health Check | http://localhost:8000/api/v1/health |
| Prisma Studio | `npm run db:studio` (port 5555) |

**Demo credentials:**
```
Admin:      admin@navorademo.com / Password123
Manager:    manager@navorademo.com / Password123
Dispatcher: dispatcher@navorademo.com / Password123
```

---

## 💻 Local Development (without Docker)

```bash
# Install all dependencies
cd backend && npm install
cd ../frontend && npm install

# Set up local .env
cp .env.example .env
# Update DATABASE_URL to use localhost:5432 instead of postgres:5432

# Run PostgreSQL locally (or use Docker just for DB)
docker-compose up postgres -d

# Apply migrations and seed
cd backend
npx prisma migrate dev
npx tsx prisma/seed.ts

# Start backend (port 8000)
npm run dev

# In another terminal: start frontend (port 5173)
cd frontend
npm run dev
```

---

## 🧪 Testing

```bash
# Backend tests
cd backend && npm test

# Frontend tests
cd frontend && npm test

# Type checks
cd backend && npm run type-check
cd frontend && npm run type-check

# Lint
cd backend && npm run lint:check
cd frontend && npm run lint:check
```

---

## 🔐 Environment Configuration

See [`.env.example`](.env.example) for all available variables.

**Critical variables to set:**
```env
DATABASE_URL=postgresql://user:pass@postgres:5432/navora_db
JWT_SECRET=<64+ character random string>
CORS_ORIGIN=http://localhost:5173
```

> ⚠️ Never commit your `.env` file. Never put AI API keys in frontend env vars.

---

## 🐳 Docker Commands

```bash
# Start all services (build if needed)
docker-compose up --build

# Start in background
docker-compose up -d

# Stop services (keep data)
docker-compose down

# Stop and delete all data
docker-compose down -v

# View logs
docker-compose logs -f backend
docker-compose logs -f frontend

# Run Prisma commands inside container
docker exec navora_backend npx prisma migrate dev
docker exec navora_backend npx tsx prisma/seed.ts
docker exec navora_backend npx prisma studio
```

---

## 📸 Screenshots

> _Coming soon — screenshots will be added after Phase 2 UI completion._

---

## 🗺 Project Roadmap

- **Phase 1** ✅ — Foundation: monorepo, design system, Docker, DB schema, auth, health check
- **Phase 2** 🔜 — Frontend shell: full navigation, responsive design, dashboard charts
- **Phase 3** 🔜 — Backend + DB: full CRUD for drivers, vehicles, orders; real API data
- **Phase 4** 🔜 — Fleet intelligence: GPS sim, Socket.IO, Leaflet map, OSRM routing, dispatch engine
- **Phase 5** 🔜 — AI Copilot: LLM integration, context retrieval, action confirmation
- **Phase 6** 🔜 — Production: security hardening, optimization, deployment, CI/CD

See [`docs/DEVELOPMENT_ROADMAP.md`](docs/DEVELOPMENT_ROADMAP.md) for detailed roadmap.

---

## 📄 License

MIT — see [LICENSE](LICENSE) for details.

---

*Built with ❤️ as a portfolio-grade engineering project demonstrating full-stack architecture, real-time systems, and AI integration.*
