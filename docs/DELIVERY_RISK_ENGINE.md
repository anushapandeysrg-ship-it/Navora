# Predictive Delivery Risk Engine

Scores every open order (`PENDING`, `ASSIGNED`, `PICKED_UP`, `IN_TRANSIT`, `DELAYED`) from 0 to 100 for the chance it misses its deadline. It is rules-based and explainable: no AI model decides anything, the same input always gives the same score, and every point is traceable to a named factor. The Copilot can only quote these backend numbers.

## Levels
| Score | Level |
|---|---|
| 0–29 | Low |
| 30–59 | Medium |
| 60–79 | High |
| 80–100 | Critical |

## Factors (weights add up to 100)
| Factor | Max | Rule |
|---|---|---|
| Deadline pressure | 35 | `slack` = deadline − projected arrival (minutes). `cushion = max(30, 0.5 × trip minutes)`. Points = `35 × clamp((2·cushion − slack) / (3·cushion), 0, 1)`. No deadline gives 0 |
| Assignment status | 15 | Marked delayed 8; waiting and no driver/vehicle can take it 15; waiting 6; assigned, not picked up 3; on the road 0 |
| Driver record | 10 | `min(10, (1 − on-time rate) × 40)`. No history 3 |
| Vehicle health | 10 | In maintenance 10; service overdue 8; due in 3 days 4; due in 7 days 2 |
| Priority and load | 10 | Urgent 6, high 4, normal 2, low 0; +2 fragile; +2 vehicle at 90% of capacity or more |
| Distance left | 10 | `min(10, km left / 25 × 10)`, +1 when the route is a straight-line estimate |
| Backlog pressure | 10 | Waiting orders only: `10 × clamp(waiting orders / (idle drivers + 1) / 4)` |

**Overdue floor:** an open order whose deadline has passed is scored at least 85 (Critical). The breakdown shows this as its own line so the points still add up.

## Where the inputs come from
- **Dispatched orders:** the active route (progress, remaining minutes and km), the assigned driver's on-time record, the vehicle's status and service date.
- **Waiting orders:** the best driver who could take it now, using the same eligibility and scoring as Dispatch. Projected arrival = pickup ETA + delivery estimate (`estimateMinutes`, 1.3 × straight-line km at 22 km/h). With no eligible driver it assumes a 45 minute wait (`NO_DRIVER_WAIT_MIN`).
- Risk reads never call the routing service, so they are fast and work offline.

## Monitoring and alerts
- A monitor runs every 30 seconds and checks each organization when its own interval has passed (default 5 minutes, 1–60).
- It stores a history row (`delivery_risk_assessments`) when the level changes or the score moves by 5 or more, so the table stays small.
- It notifies when an order reaches the organization's chosen level or worse (default High), category `RISK`. One notification per order and level: `risk:<orderId>:<LEVEL>`. An order that gets worse (High to Critical) triggers a new one; the same level is never repeated.
- Settings: `GET/PATCH /risk/settings` (managers only), changes are written to the audit log.

## API (`/api/v1/risk`)
| Method and path | Who | Purpose |
|---|---|---|
| `GET /orders?level=&status=&search=` | any signed-in role | Live scores for open orders, highest first, with breakdown, reasons and actions |
| `GET /orders/:id` | any | One order's live score plus up to 30 history points. `closed: true` when the order is finished |
| `GET /summary?days=7` | any | Counts per level, average, top 5 and a daily trend |
| `GET /settings` | any | Interval, notify level, last run |
| `PATCH /settings` | admin, operations manager | `{ intervalMin 1–60, notifyLevel }` |
| `POST /refresh` | admin, manager, dispatcher | Run a check now (stores history, sends alerts) |

Reads write nothing. Other organizations' orders return 404.

## Limits
- Live traffic, weather and driver breaks are not modelled: there is no data source for them, and the UI says so.
- Distances for waiting orders are straight-line estimates.
- The trend chart fills in from the day the monitor first ran.
- Weights are fixed in code. Changing them means editing `riskEngine.ts` (the tests check they add up to 100).

## Tests
`backend/tests/risk.test.ts`: level boundaries, weights and breakdown sum, determinism, deadline monotonicity, overdue floor, no-deadline, no-driver, vehicle and driver factors, `isDue`, and API tests (ranking, filters, read-only, history only on change, no repeated notifications, threshold, detail and closed orders, summary, settings validation and roles, 401 and organization isolation). Frontend: `src/test/risk.test.tsx`.
