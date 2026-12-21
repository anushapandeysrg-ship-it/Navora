# What-if Dispatch Simulator

Lets a dispatcher compare alternative driver and vehicle assignments for a **pending** order before committing. It is read-only.

## Safety
- `POST /api/v1/dispatches/simulate` writes nothing: no dispatch, route, order status, driver or vehicle change, notification or socket event. Nothing is persisted, so there is no new table or migration.
- Approval uses the normal `POST /api/v1/dispatches` with `via: "simulation"`. The dispatch service re-checks eligibility, capacity and order status inside its transaction. If anything changed meanwhile the answer is `409` and nothing is assigned. The audit entry (`DISPATCH_ASSIGN`) records `via: "simulation"`.
- Roles: `ADMIN`, `OPERATIONS_MANAGER`, `DISPATCHER`. Viewers get `403`. Orders, drivers and vehicles of another organization return `404`.

## Request
```json
POST /api/v1/dispatches/simulate
{ "orderId": "…", "candidates": [{ "driverId": "…", "vehicleId": "…(optional)" }] }
```
`candidates` holds 1 to 5 entries. Omit it to compare the top 3 recommendations. The route is under `/dispatches` to match the existing API. A separate "get" and "compare" endpoint is not needed: one call compares any number of candidates and nothing is stored to fetch later.

## What is calculated per candidate
| Field | How |
|---|---|
| `eligible`, `blockers[]` | Driver is `AVAILABLE`/`ON_DUTY`; a vehicle exists, is not in maintenance, not on an active dispatch, and its capacity is at least the order weight |
| `score`, `breakdown`, `reasons` | The same `rankCandidates` scoring the Dispatch page uses (distance, record, capacity, deadline, out of 100). `null` when not eligible |
| `distanceToPickupKm`, `etaToPickupMin` | OSRM route from the vehicle position to pickup. Falls back to straight-line (`estimatedRoute: true`). Unknown position counts as 15 km |
| `deliveryDistanceKm`, `deliveryDurationMin` | OSRM pickup → drop-off, computed once |
| `estimatedDeliveryAt` | now + pickup minutes + delivery minutes |
| `deadlineSlackMin`, `meetsDeadline` | deadline minus estimated delivery. `null` when the order has no deadline |
| `additionalDistanceKm` | the drive to the pickup, beyond the delivery itself |
| `workload` | active deliveries and deliveries completed in the last 24 h |
| `bestIndex` | highest score among candidates that are eligible and expected to meet the deadline |

## Impact analysis
For an eligible candidate the other pending orders (up to 20) are re-ranked with and without the chosen driver and vehicle removed from the free pool. An order is reported when it loses all options (`no_option`), loses a deadline-feasible option (`deadline_at_risk`) or gets a lower best score (`worse`). `scenario.before/after` shows idle drivers, free vehicles, vehicles on delivery, waiting orders and how many still have a feasible driver. Only idle drivers and free vehicles are assignable, so deliveries under way are never affected.

## Limits
- Traffic, driver breaks and multi-stop plans are not modelled. Times are OSRM or straight-line estimates.
- Without a position a vehicle is scored as 15 km away.
- A simulation is a snapshot. Conditions may change before approval, which is why approval validates again.

## UI
`/simulator` ("What-if" in the sidebar): choose a pending order, tick up to 4 drivers (optionally a vehicle each) or use "Compare top recommendations", then compare cards side by side, a travel-time chart and the impact panel. Approving asks for confirmation.

## Tests
`backend/tests/simulation.test.ts` (unit tests for blocker and pool logic, API tests with `TEST_DATABASE_URL`): multiple candidates, ineligible driver, capacity, maintenance, busy vehicle, expired deadline, read-only guarantee (row snapshots, counts and no socket events), approval conflicts, audit trail, 401/403/404/422. Frontend: `src/test/whatif.test.tsx`.
