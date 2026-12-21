# API overview

Base path `/api/v1`. Every route except `health` and `auth` needs `Authorization: Bearer <JWT>`. Roles are enforced on the server: `ADMIN`, `OPERATIONS_MANAGER` (manage), `DISPATCHER` (operate), `VIEWER` (read only). Responses are `{ success, data }` or `{ success: false, error, code, details? }`. Validation errors are `422`. All data is scoped to the caller's organization.

| Area | Paths | Notes |
|---|---|---|
| Auth | `/auth/*` | Rate limited |
| Orders, drivers, vehicles | `/orders`, `/drivers`, `/vehicles` | CRUD, status changes, history |
| Dispatch | `/dispatches` (`/fleet`, `/options`, `/route-options`, `/history`, `/simulation`, `/reject`, `/simulate`, `/explain`, `/weights`, `/fairness`) | `POST /` assigns. Optional `via: "simulation"` |
| Calendar | `/calendar` | Derived and manual events |
| Notifications | `/notifications` | Filter by `category` |
| Dashboard | `/dashboard` | |
| Copilot | `/copilot` | Read-only tools plus proposals a manager must confirm |
| Delivery risk | `/risk` | See [DELIVERY_RISK_ENGINE.md](DELIVERY_RISK_ENGINE.md) |
| Explainable dispatch | `/dispatches/explain`, `/weights`, `/fairness` | See [EXPLAINABLE_DISPATCH.md](EXPLAINABLE_DISPATCH.md) |
| Batching | `/batches` (`/generate`, `/:id`, `/:id/approve`, `/:id/reject`) | See [SMART_DELIVERY_BATCHING.md](SMART_DELIVERY_BATCHING.md) |
| What-if | `/dispatches/simulate` | See [WHAT_IF_SIMULATOR.md](WHAT_IF_SIMULATOR.md) |

The Phase 1 prompt named `/dispatch`; the existing plural `/dispatches` was kept.
