# Database schema (PostgreSQL, Prisma)

Source of truth: `backend/prisma/schema.prisma` and `backend/prisma/migrations`.

Every business table carries `organizationId`, and every query filters by it.

| Table | Purpose |
|---|---|
| `organizations` | Tenant. Also holds `simulationPausedAt` and the risk settings (`riskIntervalMin`, `riskNotifyLevel`, `riskLastRunAt`) and `dispatchWeights` (JSON, null = default scoring weights) |
| `users` | Login, role |
| `drivers`, `vehicles` | Fleet. Vehicles have position, status, `maintenanceDueAt` |
| `orders`, `order_status_history` | Deliveries and their status trail |
| `dispatches`, `routes` | Assignment (one per order) and its planned route |
| `maintenance_records`, `calendar_events` | Service history and manual events |
| `notifications` | Alerts with a `category` and `relatedEntity` |
| `audit_logs` | Who changed what |
| `delivery_risk_assessments` | Risk history per order: score, level, breakdown, reasons, actions. Written only when the level changes or the score moves by 5 or more |
| `delivery_batches`, `delivery_batch_stops` | Proposed and approved multi-order trips and their ordered stops. `dispatches.batchId` links an approved batch to its dispatches |

The What-if simulator stores nothing. PostGIS is required for batching (enabled by the batching migration).
