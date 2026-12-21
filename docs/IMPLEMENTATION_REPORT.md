# Core Operations Modules: Implementation Report

## 1. Files created

**Backend:** `routes/calendar.ts`, `services/{calendarService,notify,orderHistory}.ts`, `tests/integration.test.ts`, `eslint.config.mjs`, migrations `operations_phase1`, `simulation_pause`, `calendar_and_notification_category`.

**Frontend:** `pages/{CalendarPage,NotificationsPage}.tsx`, `components/details/*`, `components/dispatch/DispatchPanel.tsx`, `components/map/RoutePreview.tsx`, `services/calendar.ts`, `test/{calendar,dispatch}.test.tsx`.

**Docs:** this report.

## 2. Files modified

Order, driver, vehicle, dispatch, notification and dashboard routes; dispatch, fleet, matching, routing, notification and copilot services; Prisma schema and seed; the matching frontend pages, shared components, hooks and services; README, architecture and roadmap. `git log --stat` gives the exact list.

## 3. Database changes

- **New:** `OrderStatusHistory`, `MaintenanceRecord`, `CalendarEvent`.
- **Changed:** `Notification.category`, `Vehicle.maintenanceDueAt`, `Organization.simulationPausedAt`; new statuses for drivers (`ON_DUTY`, `UNAVAILABLE`) and orders (`DELAYED`).

## 4. API endpoints (all under `/api/v1`)

| Group | Endpoints |
|---|---|
| Auth | `POST /auth/register`, `POST /auth/login`, `GET /auth/me` |
| Orders | `GET, POST /orders`; `GET, PATCH /orders/:id`; `PATCH /orders/:id/status` |
| Drivers | `GET, POST /drivers`; `GET, PATCH, DELETE /drivers/:id`; `PATCH /drivers/:id/status`; `POST /drivers/:id/activate` |
| Vehicles | `GET, POST /vehicles`; `GET, PATCH, DELETE /vehicles/:id`; `POST /vehicles/:id/maintenance`, `/activate` |
| Dispatch, routes, fleet | `GET, POST /dispatches`; `GET /dispatches/{options,route-options,history,fleet,simulation}`; `POST /dispatches/{simulation,reject}` |
| Calendar | `GET, POST /calendar`; `PATCH, DELETE /calendar/:id` |
| Notifications | `GET /notifications`; `POST /notifications/read-all`; `PATCH /notifications/:id` |
| Dashboard, copilot, health | `GET /dashboard`; `POST /copilot/chat`, `/copilot/confirm`; `GET /health` |

Route and fleet functions live under `/dispatches` rather than separate `/routes` and `/fleet` paths, and analytics uses `/dashboard`.

## 5. Frontend pages

Dashboard, Live Fleet (with recent routes), Orders, Dispatch, Drivers, Vehicles, Calendar, Notifications, Maintenance, Analytics, AI Copilot, Settings, Profile, Login, Register. Settings only controls the sidebar layout; account details are read-only.

## 6. Functional features

Order, driver and vehicle management; recommended and manual dispatch with validation; route calculation; simulated live tracking; calendar; event-driven notifications; dashboard and analytics from database data.

## 7. Needs external configuration

- AI copilot: a Google Gemini API key.
- Road routes: the public OSRM demo server by default, which has no uptime guarantee.

## 8. Tests

- Backend: 22 tests, including 6 that run the API against a real database (order updates, driver and vehicle availability, capacity, simultaneous and duplicate assignment, routing failure, position events, calendar, notifications, dashboard counts).
- Frontend: 14 component and unit tests.
- Type-check, lint and production build pass.
- Not covered: browser end-to-end tests, the real Socket.IO transport (the event publisher is mocked), visual checks.

## 9. Docker

See "Run locally" in the [README](../README.md).

## 10. Known limitations

- GPS is simulated and there is no live traffic data.
- Driver shifts are entered as calendar events, not derived from driver records.
- The notification list shows the latest 50; read state is shared across the organization.
- Pages other than Live Fleet update by polling or on reload.
- The simulator assumes a single API instance.
- Not deployed yet.
