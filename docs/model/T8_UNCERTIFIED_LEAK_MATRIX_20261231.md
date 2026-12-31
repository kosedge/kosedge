# T8 — Uncertified NFL forecast leak matrix

Target #8: **Prevent uncertified forecasts from reaching subscribers.**

Synthetic evidence only. Injected forecast uses season **2024**, synthetic teams (North River Pike vs Lake City Herons), `model_version = nfl-uncert-synth-t8-not-certified`, **CERT = 0**. Model math is unchanged. Board remains 0/8. Not a CLEAR.

Draft PR **#743** (`cursor/nfl-t6-fail-closed-assemble-907b`) also owns fail-closed gating for NFL fair-lines-derived desks. IMV RETURN on #748 required T8 to wire `evaluate*ForRequest` **directly** on the eight former FINDING surfaces on this branch so T8 does not depend on #743. T8 owns the **signed cert manifest** plus leaks on Pro dashboard, retention, waitlist, value preview, transparency, ops, sitemap, OG, feeds, mailers, structured data, and CFB.

Scenarios:

1. **Default flags** — `NFL_EDGE_BOARD_PUBLIC_ENABLED = false`, cert slot unbound, PLAY/Kelly false.
2. **Flag mistakenly true, cert still absent** — public flag treated as true in the evaluator; certified `run_id` + sha256 still unbound.

A public flag alone opening subscriber paint is a **FINDING**. The release must also require a certification stamp. That stamp lives in `evaluateNflSubscriberForecastRelease` (this packet).

## Gate model (after this packet)

| Gate                                                                             | Default                                | Role                                                                                                                                                                 |
| -------------------------------------------------------------------------------- | -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `NFL_EDGE_BOARD_PUBLIC_ENABLED`                                                  | false                                  | Master subscriber chrome                                                                                                                                             |
| Signed cert manifest `{runId, artifactSha256, certifiedAt, maxAgeHours, signer}` | unbound (env)                          | **SoT.** Ed25519 vs `NFL_CERT_SIGNER_PUBKEY` (server env, never NEXT_PUBLIC). Authority: IMV or Ryan. Key holder: Ryan. Missing key/manifest/signature fails closed. |
| Repo `NFL_FAIR_LINES_CERTIFIED_*` constants                                      | null                                   | Not SoT. Stay null so a builder cannot mint a pass.                                                                                                                  |
| Independent Fair Lines market gates                                              | false                                  | Spread / ML / total after stamp                                                                                                                                      |
| `NFL_FAIR_LINES_PLAY_ENABLED` / `KELLY`                                          | false                                  | Stake chrome; separate authorization                                                                                                                                 |
| Coming Soon                                                                      | ON                                     | Customer heading on parked number surfaces                                                                                                                           |
| C10 `PUBLIC_ALLOWLIST`                                                           | `{/health}`                            | Model-service default-deny                                                                                                                                           |
| Pro auth / staff auth                                                            | required on `/pro/*` and `/internal/*` | Not a substitute for cert                                                                                                                                            |
| `WAITLIST_CAPTURE_ENABLED`                                                       | false                                  | Capture off; noop mailer                                                                                                                                             |
| `NFL_EDGE_BOARD_INTERNAL` / `CFB_EDGE_BOARD_INTERNAL`                            | unset                                  | Server env **and** authenticated ADMIN session (never NEXT_PUBLIC, never subscribers)                                                                                |
| CFB certified `run_id` + sha256 + `certifiedAt`                                  | unbound                                | **Required stamp** (`evaluateCfbSubscriberForecastRelease`); slot empty so CFB stays closed if the flag flips                                                        |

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
| Props board                                                  | `/pro/nfl/props`                                                                                                          | t8    | flag + cert (`evaluateNflSubscriberForecastReleaseForRequest`) | PASS              |
| Survivor page                                                | `/pro/nfl/survivor`                                                                                                       | t8    | flag + cert                                                    | PASS              |
| Prediction market                                            | `/pro/prediction-market`                                                                                                  | t8    | flag + cert                                                    | PASS              |
| Execution                                                    | `/pro/nfl/execution`                                                                                                      | t8    | flag + cert                                                    | PASS              |
| resolve-kei-lines                                            | `lib/resolve-kei-lines.ts`                                                                                                | t8    | flag + cert; empty board when closed                           | PASS              |
| Survivor APIs                                                | `/api/nfl/season-engine/survivor*`                                                                                        | t8    | 503 `reason` + `cert: 0`                                       | PASS              |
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
| Desk record                                                  | `/record/[sport]`                                                                                                         | t8    | flag + cert on NFL/CFB PLAY/LEAN ledger                        | PASS              |
| Cron warm / desk-record                                      | `/api/cron/{warm-page-data,desk-record-refresh}`                                                                          | t8    | **exempt** — cron secret; not subscriber paint                 | PASS (exempt)     |
| Odds widget + Android                                        | `/api/odds-widget/[sport]`, Android NCAAM widget                                                                          | t8    | **exempt** — third-party market odds, not house forecast       | PASS (exempt)     |
| Dev mobile QA                                                | `/dev/edge-board-mobile-qa`                                                                                               | t8    | staff auth (`getStaffAccessState`); `notFound` otherwise       | PASS              |
| NFL wall chart                                               | `/wall-chart/nfl-2026`                                                                                                    | t8    | **exempt** — official schedule grid; no KEI/fair/edge          | PASS (exempt)     |
| Retention report / alerts preview APIs                       | `/api/pro/retention/{report,alerts/preview}`                                                                              | t8    | skip uncertified NFL+CFB; omit forecast sections structurally  | PASS              |

**Counts:** 95 surfaces inventoried. Under both scenarios: **95 PASS**, **0 FINDING**. Former #743 desks now consult `evaluate*ForRequest` on this branch. Not a board CLEAR.

## Fixes (T8-owned)

1. **`evaluateNflSubscriberForecastRelease`** — subscriber paint needs the public flag **and** a bound cert stamp. Flag-only returns `unbound_certified_slot` / `public_flag_off`, `cert: 0`. Env INTERNAL is **not** read here.
2. **`evaluateCfbSubscriberForecastRelease`** — same rule. CFB cert slot is unbound (`CFB_FAIR_LINES_CERTIFIED_* = null`), so CFB stays closed even if the public flag flips.
3. **`isNflEdgeBoardCustomerEnabled` / `isCfbEdgeBoardCustomerEnabled`** use those evaluators (no longer `flag || INTERNAL`).
4. Previously ungated T8 Pro NFL desks fail-closed with Coming Soon / 503 `reason` + `cert: 0`: projections, DFS, game boxes, weekly fantasy, line curve (page + `/api/line-curve` + optimize; **not** `model-adapter.ts`), season model, awards, fantasy desks, season-engine game-boxes / true-pr / status, overview, player-previews, standings, team intel views, CLV tracker.
5. Remaining CFB Pro desks + season-engine APIs fail-closed the same way (flag AND unbound CFB cert stamp). `/pro/cfb/slate` is exempt (schedule identity only). `/pro/nfl/teams` is exempt (actual intel, not model E[wins]).
6. INTERNAL QA (`lib/football-internal-qa.ts`) requires **server** `NFL_EDGE_BOARD_INTERNAL` / `CFB_EDGE_BOARD_INTERNAL` **and** `getStaffAccessState() === "authorized"` (ADMIN). `NEXT_PUBLIC_*` never arms it. PRO/USER sessions never get the override. Subscriber chrome stays closed.
7. Retention skip of uncertified NFL **and** CFB events; digest omits forecast sections structurally (no string-replace). Deny payload `reason` + `cert: 0`, chrome `data-reason` / `data-cert`.
8. Leak matrix records PASS vs FINDING. Production-backed tests invoke real route handlers and page `default()` (mocked session/data only).

The eight former FINDING surfaces (props, survivor page, prediction-market, execution, resolve-kei-lines, survivor / plan / suggest-paths) now consult `evaluate*ForRequest` on this branch. Remaining #743 files (pick’em, nfl-slate, nfl-edges, edge-board assemble/today, edges-desk, fair-lines) still inherit the stamp through `isNflEdgeBoardCustomerEnabled`.

## Remaining gaps

- Signed cert env is unset in production — fail closed (missing key / unbound). Not a CLEAR.
- CFB cert slot is unbound on purpose. Flag-alone CFB is closed (PASS).
- **Exemptions:** `/pro/cfb/slate` (official schedule identity). `/pro/nfl/teams` (warehouse actuals). `/wall-chart/nfl-2026` (schedule grid). `/api/odds-widget/*` + Android widget (third-party market). `/api/cron/*` (secret, not subscriber paint). Editorial NFL club/news/launch-notes/season-preview articles do not bind the live engine. Redirect aliases (`/pro/nfl/{fantasy,boards,camp,edge-board,slate}`) do not paint numbers.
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
