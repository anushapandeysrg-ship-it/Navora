# Smart Delivery Batching

Finds waiting orders that one vehicle can carry together on one multi-stop route. The engine only **proposes**. Nothing is dispatched until a manager approves, and approval re-checks everything inside a single transaction. No AI model is involved.

## How a proposal is built
1. **Candidates:** all `PENDING` orders (up to 200), earliest deadline first.
2. **Grouping with PostGIS:** `ST_ClusterDBSCAN` (minpoints 1, distances in metres in the local UTM zone) groups orders whose **pickups** are within `pickupKm` of each other (default 5), then splits each group by **drop-offs** within `dropoffKm` (default 4). If PostGIS is missing the same grouping runs in TypeScript, and the result says which engine was used.
3. **Capacity:** each group is packed into bins that fit the largest free vehicle and at most `maxOrders` (default 5) orders.
4. **Driver and vehicle:** the best free pair that can carry the bin's total weight, chosen with the same eligibility and scoring (and weights) as dispatch. Each pair is used once.
5. **Stop sequence:** every order has a pickup and a delivery stop, and a pickup always comes before its own delivery.
   - *Nearest neighbour:* go to the nearest open stop, except a delivery with less than 20 minutes of slack, which goes first.
   - *Local improvement:* repeatedly try moving one stop elsewhere or reversing a stretch (2-opt), keeping only valid sequences that lower the cost. Cost = distance + 0.5 km per minute of lateness.
6. **Deadline guard:** an order that would be late in the batch but is on time alone is taken out of the batch (reported as not batched).
7. **Saving check:** a batch is proposed only if it saves at least `minSavingPct` (default 10%) distance.

## Savings estimate
Batched plan versus the same orders as **separate trips from the same start** (start to pickup to drop-off, for each). Both use straight-line distance × 1.3 at 22 km/h, the model used across dispatch, so the comparison is like for like. It is an estimate: traffic and loading time are not included, and real roads draw the map line only.

## Manager actions
| Action | Endpoint | Rules |
|---|---|---|
| Suggest | `POST /batches/generate` | admin, manager, dispatcher. Replaces undecided proposals. Writes only batch rows |
| List and view | `GET /batches?status=`, `GET /batches/:id` | any signed-in role |
| Edit | `PATCH /batches/:id` | admin, manager. Remove orders (at least two must remain), change driver or vehicle. Availability, capacity and deadlines are checked and the route is planned again |
| Approve | `POST /batches/:id/approve` | admin, manager |
| Reject | `POST /batches/:id/reject` | admin, manager. Optional note |

## Approval (one transaction)
The batch must still be `PROPOSED`, every order still `PENDING`, the driver still assignable and the vehicle free, in service and big enough. Then it: claims the batch, moves the vehicle to the driver if needed, sets the driver `ON_DELIVERY`, sets each order `ASSIGNED`, creates one dispatch per order (all carrying the `batchId`), and puts one route with the stop fractions on the dispatch of the last delivery. Anything that changed rolls the whole thing back with `409`. Two simultaneous approvals: exactly one succeeds. Each order gets a `DISPATCH_ASSIGN` audit entry with `via: "batch"`, plus a batch audit entry.

## While the trip runs
The GPS simulator moves the vehicle along the one route and picks up and delivers each order when it passes that stop. The driver stays on delivery until the last order is finished. Delivery risk counts only the part of the trip up to each order's own delivery. Live Fleet shows "batch of N orders".

## Database
- `delivery_batches`: status, driver, vehicle, load and capacity, planned and separate distance/time, summary (reasons, savings, map path).
- `delivery_batch_stops`: sequence, type, order, coordinates, ETA, deadline slack.
- `dispatches.batchId`: links the dispatches of an approved batch.
- The migration also runs `CREATE EXTENSION IF NOT EXISTS postgis` (already enabled locally by `docker/postgres/init.sql`; Neon supports it).

## Limits
- Pickups are all done before deliveries are mixed in only when that is cheaper; there is no dwell time at stops.
- One vehicle per batch, no return trip, no time windows other than the delivery deadline.
- If the order that carries the route (the last delivery) is cancelled mid-trip, the remaining orders of that batch stop moving and need manual handling.
- The map path needs the routing service; otherwise it is straight segments, marked as estimated.
- The 200-order cap keeps proposals fast.

## Tests
`backend/tests/batching.test.ts`: sequence validity, pickup-before-delivery, urgent-first, improvement never worse, savings, clustering, packing, PostGIS grouping, proposals change nothing, replacement of old proposals, capacity, edits, transactional approval and the running trip, stale orders and drivers, simultaneous approvals, rejection, validation, roles and organization isolation. Frontend: `src/test/batching.test.tsx`.
