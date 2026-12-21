# Explainable Dispatch Intelligence

Makes every dispatch recommendation traceable. Dispatch stays deterministic backend logic: the explanation describes the decision, it never makes one, and a manager always confirms the assignment.

## Order of decisions
1. **Hard eligibility first.** A driver and vehicle must pass every check before any score is computed:
   driver active, driver `AVAILABLE`/`ON_DUTY`, a vehicle is available, vehicle in service (not in maintenance), vehicle not on another delivery, capacity at least the load.
2. **Weighted score** (0–100) for those who pass. Weights can never re-admit an ineligible driver.
3. **A manager confirms.** `POST /dispatches` revalidates everything again in a transaction.

## Scoring and weights
| Factor | Default points | How it is earned |
|---|---|---|
| Distance to pickup | 45 | `weight × max(0, 15 − km) / 15`. Unknown location counts as 15 km |
| On-time record | 25 | `weight × on-time rate` (80% when there is no history) |
| Vehicle fit | 10 | `weight × min(1, 0.4 + 2 × load / capacity)`, so a huge vehicle for a small load scores lower |
| Deadline | 20 | Full points if the order can plausibly arrive by its deadline (or has none), else 0 |
| Workload balance | 0 (off) | `weight × (1 − (recent − fewest) / (most − fewest))`, using assignments in the last 7 days |

Weights are integers that must add up to exactly 100. **Urgent and high priority** orders move 15 points (or what is left) from on-time record to distance, so the defaults become 60/10/10/20. With the defaults the scores are identical to the earlier version.

Weights are stored per organization (`organizations.dispatchWeights`, null = defaults). The What-if simulator and the risk engine use the same weights.

## The explanation (`GET /dispatches/explain?orderId=`)
For each eligible driver: rank, score, points behind #1, the eligibility checks, one entry per factor (`weight`, `points`, plain-language `detail`), strengths and concerns, and a one-paragraph summary. It also lists every active driver who was **not** considered and why (for example "Driver is off duty", "KA-01 is in maintenance", "50 kg load, 5 kg capacity", or rejected by a manager earlier).

## API
| Method and path | Who | Purpose |
|---|---|---|
| `GET /dispatches/explain?orderId=` | admin, manager, dispatcher | Structured explanation (read-only) |
| `GET /dispatches/weights` | same | Current weights |
| `PUT /dispatches/weights` | admin, manager | Replace the weights. Must total 100 |
| `POST /dispatches/weights/reset` | admin, manager | Back to defaults |
| `GET /dispatches/fairness?days=7` | admin, manager, dispatcher | Assignments per driver, follow/override counts |
| `POST /dispatches` | admin, manager, dispatcher | Also accepts `overrideReason` (max 300 characters) |

Weight changes are audit-logged (old and new values).

## Audit trail
Every `DISPATCH_ASSIGN` audit entry now carries a `decision` block: the driver recommended at that moment and their score, the chosen driver's rank and score, whether the top recommendation was followed, the weights in force, and the manager's `overrideReason` when they chose someone else. The reason is optional so urgent work is never blocked.

## Fairness report
Assignments and share per driver over the last N days, compared with an even split, plus how often managers followed the top recommendation and the recent overrides with their reasons. It is informational. Uneven shares are normal when drivers differ in location or availability; raise the workload-balance weight to spread work.

## Copilot
The new `explain_recommendation` tool returns the backend explanation. The assistant is told to describe only what the tool returns and never to change or invent scores. It still cannot assign anything.

## UI
Dispatch page, "Why this recommendation?": per-candidate tabs with factor bars and eligibility checks, tick two or three candidates for a side-by-side table, and a list of drivers who were not considered. The "Scoring rules and fairness" tab holds the weight sliders (managers) and the fairness report. A free-text field lets a dispatcher record why they are not taking the top recommendation.

## Limits
- Fairness looks at assignment counts only, not distance driven or hours worked.
- Routing times are estimates, so distance and deadline points are too.
- A recorded override reason is free text and is not validated.

## Tests
`backend/tests/explain.test.ts`: parity with the default weights, urgent shift, weights changing the order, fairness, weight validation, each hard check, and API tests for explanations and excluded drivers, weights never re-admitting ineligible drivers, weight validation and roles, audit decision with and without an override, fairness, 401/403/404/409/422. Frontend: `src/test/whypanel.test.tsx`.
