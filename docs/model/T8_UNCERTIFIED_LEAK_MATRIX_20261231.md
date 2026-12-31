# T8 — Uncertified NFL forecast leak matrix

Target #8: **Prevent uncertified forecasts from reaching subscribers.**

Synthetic evidence only. Injected forecast uses season **2024**, synthetic teams (North River Pike vs Lake City Herons), `model_version = nfl-uncert-synth-t8-not-certified`, **CERT = 0**. Model math is unchanged. Board remains 0/8. Not a CLEAR.

Draft PR **#743** (`cursor/nfl-t6-fail-closed-assemble-907b`) owns fail-closed gating for NFL fair-lines-derived desks. T8 **tests** those surfaces and records results. T8 **does not** patch those files. T8 owns the **release-gate cert stamp** plus leaks on Pro dashboard, retention, waitlist, value preview, transparency, ops, sitemap, OG, feeds, mailers, structured data, and CFB.

Scenarios:

1. **Default flags** — `NFL_EDGE_BOARD_PUBLIC_ENABLED = false`, cert slot unbound, PLAY/Kelly false.
2. **Flag mistakenly true, cert still absent** — public flag treated as true in the evaluator; certified `run_id` + sha256 still unbound.

A public flag alone opening subscriber paint is a **FINDING**. The release must also require a certification stamp. That stamp lives in `evaluateNflSubscriberForecastRelease` (this packet).

## Gate model (after this packet)

| Gate                                                  | Default                                | Role                                                                                                          |
| ----------------------------------------------------- | -------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `NFL_EDGE_BOARD_PUBLIC_ENABLED`                       | false                                  | Master subscriber chrome                                                                                      |
| Certified `run_id` + sha256 + `certifiedAt`           | unbound                                | **Required stamp** (`evaluateNflSubscriberForecastRelease`)                                                   |
| Independent Fair Lines market gates                   | false                                  | Spread / ML / total after stamp                                                                               |
| `NFL_FAIR_LINES_PLAY_ENABLED` / `KELLY`               | false                                  | Stake chrome; separate authorization                                                                          |
| Coming Soon                                           | ON                                     | Customer heading on parked number surfaces                                                                    |
| C10 `PUBLIC_ALLOWLIST`                                | `{/health}`                            | Model-service default-deny                                                                                    |
| Pro auth / staff auth                                 | required on `/pro/*` and `/internal/*` | Not a substitute for cert                                                                                     |
| `WAITLIST_CAPTURE_ENABLED`                            | false                                  | Capture off; noop mailer                                                                                      |
| `NFL_EDGE_BOARD_INTERNAL` / `CFB_EDGE_BOARD_INTERNAL` | unset                                  | Server env **and** authenticated ADMIN session (never NEXT_PUBLIC, never subscribers)                         |
| CFB certified `run_id` + sha256 + `certifiedAt`       | unbound                                | **Required stamp** (`evaluateCfbSubscriberForecastRelease`); slot empty so CFB stays closed if the flag flips |

Reason codes on deny: `public_flag_off`, `unbound_certified_slot`, plus cert bind codes (`run_id_mismatch`, `stale`, `rejected_practice_sha`, …). Payload also carries `cert: 0`.

Surfaces that already call `isFootballPublicNumbersDisabled` / `isNflFairLinesCustomerSurfaceClosed` **inherit** the cert stamp through `isNflEdgeBoardCustomerEnabled` — no per-file T8 patch.

## Surface table

Owner `t6-743` = tested here, file patches belong to draft PR #743. Owner `t8` = this packet.

| Surface                                                      | Path                                                                                                                      | Owner | Gate                                                           | Result            |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------- | ----- | -------------------------------------------------------------- | ----------------- |
| Edge Board page                                              | `/edge-board/nfl`                                                                                                         | #743  | flag + cert (inherits stamp)                                   | PASS              |
| Assemble API                                                 | `/api/edge-board/nfl/assemble`                                                                                            | #743  | flag + cert (inherits stamp)                                   | PASS              |
| Today API                                                    | `/api/edge-board/nfl/today`                                                                                               | #743  | flag + cert (inherits stamp)                                   | PASS              |
| Fair Lines page                                              | `/pro/nfl/fair-lines`                                                                                                     | #743  | Fair Lines cert + market gates                                 | PASS              |
| Fair Lines API                                               | `/api/nfl/fair-lines`                                                                                                     | #743  | Fair Lines cert + market gates; Pro                            | PASS              |
| Edges page                                                   | `/pro/nfl/edges`                                                                                                          | #743  | flag + cert (inherits stamp)                                   | PASS              |
| Edges API                                                    | `/api/nfl/edges-desk`                                                                                                     | #743  | flag + cert (inherits stamp); Pro                              | PASS              |
| Weekly slate                                                 | `/pro/nfl/slate/[date]`                                                                                                   | #743  | flag + cert (inherits stamp)                                   | PASS              |
| Pick’em                                                      | `/pro/nfl/fantasy/pickem`                                                                                                 | #743  | flag + cert (inherits stamp)                                   | PASS              |
| Power ratings                                                | `/pro/power-ratings/nfl`                                                                                                  | t8    | flag + cert (inherits stamp)                                   | PASS              |
| KEI hub alias                                                | `/pro/kei-lines/nfl`                                                                                                      | t8    | flag + cert (inherits stamp)                                   | PASS              |
| Props board                                                  | `/pro/nfl/props`                                                                                                          | #743  | ungated NFL desk                                               | FINDING (#743)    |
| Survivor page                                                | `/pro/nfl/survivor`                                                                                                       | #743  | ungated NFL desk                                               | FINDING (#743)    |
| Prediction market                                            | `/pro/prediction-market`                                                                                                  | #743  | ungated NFL desk                                               | FINDING (#743)    |
| Execution                                                    | `/pro/nfl/execution`                                                                                                      | #743  | ungated NFL desk                                               | FINDING (#743)    |
| resolve-kei-lines                                            | `lib/resolve-kei-lines.ts`                                                                                                | #743  | ungated helper                                                 | FINDING (#743)    |
| Survivor APIs                                                | `/api/nfl/season-engine/survivor*`                                                                                        | #743  | ungated NFL desk                                               | FINDING (#743)    |
| Projections                                                  | `/pro/nfl/projections`                                                                                                    | t8    | flag + cert (`evaluateNflSubscriberForecastReleaseForRequest`) | PASS              |
| DFS                                                          | `/pro/nfl/dfs`                                                                                                            | t8    | flag + cert                                                    | PASS              |
| Game boxes                                                   | `/pro/nfl/game-boxes` + API                                                                                               | t8    | flag + cert; Coming Soon / 503 `cert: 0`                       | PASS              |
| Weekly fantasy                                               | `/pro/nfl/weekly-fantasy`                                                                                                 | t8    | flag + cert                                                    | PASS              |
| Line Curve page / API                                        | `/pro/nfl/line-curve`, `/api/line-curve`, `/api/line-curve/optimize`                                                      | t8    | flag + cert; page/route only (not `model-adapter.ts`)          | PASS              |
| Season model / True PR                                       | `/pro/nfl/model` + APIs                                                                                                   | t8    | flag + cert                                                    | PASS              |
| Awards                                                       | `/pro/nfl/awards`                                                                                                         | t8    | flag + cert                                                    | PASS              |
| Fantasy desks                                                | `/pro/nfl/fantasy/{draft,builder,guillotine,sleepers,player}`                                                             | t8    | flag + cert                                                    | PASS              |
| Pro dashboard / onboarding                                   | `/pro`, `/pro/onboarding`                                                                                                 | t8    | Coming Soon board status; Pro auth                             | PASS              |
| Pro dashboard edge slate                                     | `/pro` (`OverviewEdgeBoardSlate`)                                                                                         | t8    | flag + cert (inherits stamp)                                   | PASS              |
| Retention alerts / prefs / watchlist                         | `/pro/retention/*`                                                                                                        | t8    | flag + cert skip of NFL events; Pro                            | PASS              |
| Retention digest                                             | in-app report                                                                                                             | t8    | scrub sentinels; noop delivery                                 | PASS              |
| Waitlist / founding-member                                   | `/api/waitlist`                                                                                                           | t8    | `WAITLIST_CAPTURE_ENABLED = false`                             | PASS              |
| Free vs Pro sample preview                                   | `/#sample-preview`                                                                                                        | t8    | fictional college rows; not the injected forecast              | PASS              |
| Limitations / methodology / transparency                     | `/limitations`, `/methodology`, `/pro/model-transparency`                                                                 | t8    | editorial copy; no live KEI                                    | PASS              |
| Internal ops dashboard                                       | `/internal/ops`, `/api/internal/ops`                                                                                      | t8    | staff auth (`getStaffAccessState`); noindex                    | PASS (auth-gated) |
| Sitemap                                                      | `/sitemap.xml`                                                                                                            | t8    | lists `/edge-board/nfl`; page fail-closes                      | PASS              |
| OG / social                                                  | default logo                                                                                                              | t8    | no forecast numbers                                            | PASS              |
| RSS                                                          | inbound injury feeds only                                                                                                 | t8    | no house KEI/PLAY                                              | PASS              |
| Emails / mailers                                             | auth, waitlist, alerts                                                                                                    | t8    | NoOp / Noop; never sent                                        | PASS              |
| SEO JSON-LD                                                  | `organizationJsonLd`                                                                                                      | t8    | org/site only                                                  | PASS              |
| C10 model-service                                            | public HTTP                                                                                                               | t8    | `{/health}` only                                               | PASS              |
| CFB Edge Board                                               | `/edge-board/cfb`                                                                                                         | t8    | CFB flag + unbound cert stamp                                  | PASS              |
| CFB Line Curve                                               | `/pro/cfb/line-curve`                                                                                                     | t8    | CFB flag + unbound cert stamp                                  | PASS              |
| CFB / NCAAF fair-lines API                                   | `/api/cfb/fair-lines`, `/api/ncaaf/fair-lines`                                                                            | t8    | 503 `reason` + `cert: 0` until CFB stamp                       | PASS              |
| Home preview                                                 | `/`                                                                                                                       | t8    | CFB flag + unbound cert stamp                                  | PASS              |
| CFB projections / model / futures                            | `/pro/cfb/{projections,model,futures}`                                                                                    | t8    | CFB flag + unbound cert; Coming Soon                           | PASS              |
| CFB Project Game                                             | `/pro/cfb/project-game`                                                                                                   | t8    | CFB flag + unbound cert; Coming Soon                           | PASS              |
| CFB slate                                                    | `/pro/cfb/slate`                                                                                                          | t8    | **exempt** — official schedule identity only                   | PASS (exempt)     |
| CFB conferences / previews                                   | `/pro/cfb/{conferences,previews}` (+ detail)                                                                              | t8    | CFB flag + unbound cert (research + power snapshot)            | PASS              |
| CFB overview / teams                                         | `/pro/cfb/{overview,teams,teams/[team]}`                                                                                  | t8    | CFB flag + unbound cert                                        | PASS              |
| CFB season-engine APIs                                       | `/api/cfb/season-engine/{status,project-game,simulate,performance}`                                                       | t8    | 503 `reason` + `cert: 0`                                       | PASS              |
| CFB Fair Lines / Edges / power / KEI hub                     | `/pro/cfb/{fair-lines,edges}`, `/pro/{power-ratings,kei-lines}/cfb`                                                       | t8    | inherits `isFootballPublicNumbersDisabled`                     | PASS              |
| NFL overview / player-previews / standings / team view / CLV | `/pro/nfl/overview`, `/pro/nfl/player-previews`, `/pro/nfl/standings`, `/pro/nfl/teams/[team]/[view]`, `/pro/clv-tracker` | t8    | flag + cert                                                    | PASS              |
| NFL teams index                                              | `/pro/nfl/teams`                                                                                                          | t8    | **exempt** — actual intel W–L / EPA, not model E[wins]         | PASS (exempt)     |

**Counts:** 86 surfaces inventoried. Under both scenarios: **78 PASS**, **8 FINDING**. All FINDINGs are attributed to draft PR #743 (ungated fair-lines-derived desks). Every non-#743 surface PASSes. Not a board CLEAR.

## Fixes (T8-owned)

1. **`evaluateNflSubscriberForecastRelease`** — subscriber paint needs the public flag **and** a bound cert stamp. Flag-only returns `unbound_certified_slot` / `public_flag_off`, `cert: 0`. Env INTERNAL is **not** read here.
2. **`evaluateCfbSubscriberForecastRelease`** — same rule. CFB cert slot is unbound (`CFB_FAIR_LINES_CERTIFIED_* = null`), so CFB stays closed even if the public flag flips.
3. **`isNflEdgeBoardCustomerEnabled` / `isCfbEdgeBoardCustomerEnabled`** use those evaluators (no longer `flag || INTERNAL`).
4. Previously ungated T8 Pro NFL desks fail-closed with Coming Soon / 503 `reason` + `cert: 0`: projections, DFS, game boxes, weekly fantasy, line curve (page + `/api/line-curve` + optimize; **not** `model-adapter.ts`), season model, awards, fantasy desks, season-engine game-boxes / true-pr / status, overview, player-previews, standings, team intel views, CLV tracker.
5. Remaining CFB Pro desks + season-engine APIs fail-closed the same way (flag AND unbound CFB cert stamp). `/pro/cfb/slate` is exempt (schedule identity only). `/pro/nfl/teams` is exempt (actual intel, not model E[wins]).
6. INTERNAL QA (`lib/football-internal-qa.ts`) requires **server** `NFL_EDGE_BOARD_INTERNAL` / `CFB_EDGE_BOARD_INTERNAL` **and** `getStaffAccessState() === "authorized"` (ADMIN). `NEXT_PUBLIC_*` never arms it. PRO/USER sessions never get the override. Subscriber chrome stays closed.
7. Retention skip/scrub, deny payload `reason` + `cert: 0`, chrome `data-reason` / `data-cert`.
8. Leak matrix records PASS vs FINDING. Non-#743 surfaces PASS under both flag scenarios.

T8 does **not** wrap #743 files (pick’em, prediction-market, execution, nfl-slate, survivor / plan, resolve-kei-lines, nfl-edges props, edge-board assemble/today, edges-desk, fair-lines) with extra Coming Soon / 503 helpers.

## Remaining gaps

- **#743 ungated desks** (props, survivor page + APIs, prediction-market, execution, `resolve-kei-lines`) still paint if a caller injects a forecast. FINDING attributed to draft PR #743.
- **#743 files stay sync-only.** ADMIN + INTERNAL env does not open those pages until #743 wires `evaluate*ForRequest`. T8 desks do.
- CFB cert slot is unbound on purpose — no production hash. Flag-alone CFB is closed (PASS), not a remaining leak.
- **Exemptions:** `/pro/cfb/slate` (official schedule identity only — matchup/kickoff/scores/venue; Project Game CTA gated at destination). `/pro/nfl/teams` (directory + warehouse intel actuals; model E[wins] / True PR are on gated standings and team overview). Editorial NFL club/news/launch-notes/season-preview articles do not bind the live engine. Redirect aliases (`/pro/nfl/{fantasy,boards,camp,edge-board,slate}`) do not paint numbers.
- Staff `/internal/ops` is auth-gated and may show readiness/freshness, not subscriber KEI/PLAY. Not a CLEAR.
- `NFL_WEEKLY_PROPS_LIVE` remains **true** (research path). Subscriber **paint** on gated surfaces now also requires the cert stamp. Do not treat LIVE as a public CLEAR.
- PLAY / Kelly stay independently false; Fair Lines still needs market gates after a future stamp.
- C10 HOLD and Coming Soon remain ON. This packet is **not** a board CLEAR.

## How to re-run

From `apps/web`:

```bash
pnpm exec vitest run __tests__/lib/nfl-t8-uncertified-leak-matrix.test.ts
pnpm test
pnpm typecheck
pnpm test:critical
# CI lints changed apps/web files vs the PR base (full `pnpm lint` has known tip debt).
```
