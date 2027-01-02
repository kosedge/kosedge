# Paid product surface audit — 2026-12-31 (DRAFT)

**Status:** DRAFT · docs only · no deploy · no Railway action · no flag flips  
**Production SHA this GET wave is against:** live `www.kosedge.com` (Vercel project `kosedge`, production branch `deploy-vercel`). Repo HEAD at write time: `b0dcedfd` (PR #718 merged).  
**GET window:** `2026-12-31 11:26:42 EST` (America/New_York).  
**Method:** unauthenticated `GET` only. No cookies, no `Authorization`, no `x-kosedge-secret`, no sign-in, no paid API, no email, no purchase. User-Agent `KosEdge-PaidSurfaceAudit/20261231`.  
**Locks respected:** `NFL_EDGE_BOARD_PUBLIC_ENABLED = false`, `CFB_EDGE_BOARD_PUBLIC_ENABLED = false`, Coming Soon stays ON, NFL NO-GO, C10 HOLD, Railway services treated as deliberately offline (not probed).

This document inventories customer-facing surfaces by sport and type, records **verified** production GET evidence, then (in a separate section) ranks which surfaces could support a paid tier **without** the gated NFL model.

---

## 1. How to read this document

### 1.1 Two layers (do not collapse)

| Layer             | What it is                                            | How it was established                                                                                                                                                                                |
| ----------------- | ----------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Code contract** | Intended gating, data source, Coming Soon flags       | Read of `apps/web` route tree, `lib/auth/pro.ts`, `lib/pro-public-paths.ts`, `lib/cfb-edge-board-public.ts`, sport nav, loaders. **Not** a claim about live env var values (env files were not read). |
| **Unauth GET**    | What an anonymous browser-equivalent request received | HTTP status, `Location`, HTML/JSON body signals at `2026-12-31 11:26:42 EST`.                                                                                                                         |

### 1.2 Gating labels (code)

| Label                      | Meaning                                                                                                                                                                                                                                           |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Public**                 | Not behind `getProAccessState()`. Anyone can request the HTML (or public JSON).                                                                                                                                                                   |
| **Pro**                    | `(pro)/pro/layout.tsx` calls `getProAccessState()`. Unauthenticated → `redirect("/auth/signin?callbackUrl=/pro/welcome")`. Forbidden → `/pricing`. `OPEN_ACCESS_PREVIEW` must be the exact server string `"true"` to bypass; default fail-closed. |
| **Pro (public exception)** | Path listed in `PUBLIC_PRO_PATH_PREFIXES`: `/pro/nfl/launch-notes`, `/pro/model-transparency`.                                                                                                                                                    |
| **Gate B**                 | JSON page-data: Pro session **or** internal secret (`gateEntitledOrInternalSecret`). Fail-closed if secret unset and caller not Pro.                                                                                                              |
| **Secret**                 | Internal secret only (`verifyInternalApiSecret`). Staff `/today` routes.                                                                                                                                                                          |
| **Coming Soon (football)** | `isFootballPublicNumbersDisabled` / `isNflFairLinesCustomerSurfaceClosed` while public flags are `false`. Customer heading is the literal string `Coming soon`.                                                                                   |

### 1.3 Observed Pro HTML (important GET fact)

Unauthenticated `GET` of almost every `/pro/*` page returned **HTTP 200**, not HTTP 307. Visible text is the Pro loading shell: “Opening Pro desk… Loading research tools…”. The document also contains `signin` / `callbackUrl`. That matches App Router `redirect()` delivered as a **RSC client redirect**, not an HTTP `Location` hop.

**Verified:** anonymous curl does **not** receive `Location: /auth/signin`. A JS browser should still be sent to sign-in. Child `notFound()` (e.g. `/pro/nba/tempo`) is **not observable** unauthenticated because the layout redirect wins first.

**Exception:** `GET /pro/ncaam/kei-lines` returned **404** (no page and no `next.config` redirect; NCAAM KEI lives at `/pro/kei-lines/ncaam`).

### 1.4 What “populated” vs “empty” means here

| Term                            | Meaning in this audit                                                                                       |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| **Populated**                   | HTML/JSON contains the product the route is for (articles, schedule cells, JSON rows, doctrine body).       |
| **Shell only**                  | Chrome/nav/h1 render; live numbers are client-fetched and were empty, loading, or unauthorized at GET time. |
| **Coming soon**                 | Literal customer heading `Coming soon` (or football unavailable JSON).                                      |
| **Honest empty**                | Page states there are no tickets/games/rows without inventing numbers.                                      |
| **Loading / as-of unavailable** | Edge Board/Odds shells waiting on assemble or compare JSON.                                                 |
| **Pro loading shell**           | `/pro/*` unauth 200 with “Opening Pro desk…”. Not a populated Pro view.                                     |

This audit **does not** claim model accuracy, CLV, ROI, or beat-the-market performance.

---

## 2. Verified production facts (GET + code)

### 2.1 Kill switches (code; not flipped)

Source: `apps/web/lib/cfb-edge-board-public.ts`

- `NFL_EDGE_BOARD_PUBLIC_ENABLED = false`
- `CFB_EDGE_BOARD_PUBLIC_ENABLED = false`
- NFL Fair Lines independent market gates (`NFL_FAIR_LINES_PUBLIC_SPREAD_ENABLED` / `_ML_` / `_TOTAL_`) all `false`
- `NFL_FAIR_LINES_PLAY_ENABLED = false`, `NFL_FAIR_LINES_KELLY_ENABLED = false`
- Certified Fair Lines run id / sha256 unbound

### 2.2 Headline GET results (`2026-12-31 11:26:42 EST`)

| Bucket                                                         | Observation                                                                                                                                                 |
| -------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | --- | --- | ----- | ----------------------------------------------------------------------------------------------------------- |
| `GET /api/ping`                                                | **200** `{"ok":true,"ts":…}` — Vercel www is up.                                                                                                            |
| Homepage `/`                                                   | **200** marketing page; hero Edge Board card is **Coming soon / CFB Edge Board**.                                                                           |
| `/edge-board/nfl`, `/edge-board/cfb`                           | **200** HTML; **h1 = Coming soon**.                                                                                                                         |
| `/edge-board/ncaam                                             | nba                                                                                                                                                         | mlb | nhl | wnba` | **200** HTML shells with sport h1; **“Market as-of unavailable” + “Loading board…”** (assemble not public). |
| `/api/edge-board/nfl/assemble`, `/api/edge-board/cfb/assemble` | **503** `nfl_edge_board_unavailable` / `cfb_edge_board_unavailable`; `rows: []`; football unavailable message. (Coming Soon fail-closed **before** Gate B.) |
| `/api/edge-board/{ncaam,nba,mlb,nhl,wnba}/assemble`            | **401** `{"error":"Unauthorized"}` (Gate B).                                                                                                                |
| `/api/edge-board/*/today` (incl. ncaam today)                  | **401** Unauthorized (secret).                                                                                                                              |
| `/api/odds/{sport}/compare` for all 7 sports                   | **200** public JSON; **`rows: []`, `asOf: null`, 12 books listed `feedStatus: carried`**.                                                                   |
| `/odds/{sport}`                                                | **200** Compare Odds HTML shell (h1 “Compare Odds”). Data is client-fetched; API was empty.                                                                 |
| `/api/{nfl,nba,mlb,nhl,wnba,cfb,ncaaf}/fair-lines`             | **401** Unauthorized.                                                                                                                                       |
| Insights `/insights`, doctrine, sports, free notes             | **200** populated HTML.                                                                                                                                     |
| Pro desk notes (`tier: "pro"`)                                 | **200** teaser + “Pro desk” / pricing copy; full body not shown unauthenticated.                                                                            |
| `/record/nfl`, `/record/cfb`                                   | **200** public; **“No tickets yet” / honest empty** (no 2026 PLAY/LEAN ledger rows).                                                                        |
| `/record/{nba,mlb,nhl,wnba,ncaam}`                             | **200**; copy: **“Unknown sport token. Use CFB or NFL.”**                                                                                                   |
| `/wall-chart/nfl-2026`                                         | **200** populated 2026 schedule chart (static).                                                                                                             |
| `/pro/model-transparency`, `/pro/nfl/launch-notes`             | **200** public Pro exceptions; HTML populated.                                                                                                              |
| Other `/pro/*`                                                 | **200** Pro loading shell + signin callback in document (see §1.3).                                                                                         |
| `/pro/ncaam/kei-lines`                                         | **404**.                                                                                                                                                    |

Railway model-service was **not** called. Empty/401/503 on model-backed JSON is consistent with Gate B + Coming Soon + the stated offline worker; this audit does not diagnose Railway.

### 2.3 Index routes that do not HTTP-redirect

Code: `redirect("/edge-board/ncaam")` and `redirect("/odds/nfl")` and `redirect("/pro/nfl/overview")`.

Unauth GET of `/edge-board` and `/odds` returned **200** with “JavaScript is required… Loading desk…” — no `Location` header. Same RSC-redirect pattern as Pro layout.

Permanent config redirects that **did** emit HTTP 308/307: `/pro/{sport}/edge-board`, `/pro/nfl/boards`, `/pro/{nfl,cfb,mlb,nba,nhl,wnba}/kei-lines`, `/pro/ncaaf/fair-lines`, `/pro/ncaaf/kei-lines`, `/pro/nfl/odds`, `/pro/power-ratings/cfb`, `/pro/nfl/fantasy`, `/pro/nfl/camp`, `/pro/kei-lines/nfl`.

---

## 3. Inventory by type (code + GET)

Sports in `SPORTS`: `nfl`, `cfb`, `ncaam` (CBB), `nba`, `mlb`, `nhl`, `wnba`.

### 3.1 Edge Board

**Canonical URL:** `/edge-board/{sport}` (Product Center). Aliases 308 → canonical.

**Code data source:** HTML is an SSR shell. Rows client-fetch `GET /api/edge-board/{sport}/assemble` (`loadAssembledEdgeBoardRows`: Odds API + KEI from fair-lines / `kei_lines_{sport}.json` / CFB KEI pack). NFL/CFB assemble short-circuits to 503 while public flags are false. `/today` is secret-only.

**Homepage:** `EdgeBoard variant="home"` is a stamped CFB Week 1 **chrome** card; with CFB public disabled it renders compact **Coming soon**.

| Sport | Route                     | Gating                            | Data source (code)                      | Unauth GET `2026-12-31 11:26:42 EST`                                          |
| ----- | ------------------------- | --------------------------------- | --------------------------------------- | ----------------------------------------------------------------------------- |
| CBB   | `/edge-board`             | Public; code redirect → ncaam     | same as ncaam                           | **200** JS loading shell; **no HTTP redirect**                                |
| NFL   | `/edge-board/nfl`         | Public HTML; football Coming Soon | assemble 503 while flag false           | **200** h1 **Coming soon**                                                    |
| CFB   | `/edge-board/cfb`         | Public HTML; football Coming Soon | assemble 503 while flag false           | **200** h1 **Coming soon**                                                    |
| CBB   | `/edge-board/ncaam`       | Public HTML; Gate B JSON          | Odds + `kei_lines_ncaam.json`           | **200** h1 “College Basketball Edge Board”; as-of unavailable; Loading board… |
| NBA   | `/edge-board/nba`         | Public HTML; Gate B JSON          | Odds + model-service `/nba/fair-lines`  | **200** h1 “NBA Edge Board”; Loading board…                                   |
| MLB   | `/edge-board/mlb`         | Public HTML; Gate B JSON          | Odds + model-service `/mlb/fair-lines`  | **200** h1 “MLB Edge Board”; Loading board…                                   |
| NHL   | `/edge-board/nhl`         | Public HTML; Gate B JSON          | Odds + model-service `/nhl/fair-lines`  | **200** h1 “NHL Edge Board”; Loading board…                                   |
| WNBA  | `/edge-board/wnba`        | Public HTML; Gate B JSON          | Odds + model-service `/wnba/fair-lines` | **200** h1 “WNBA Edge Board”; Loading board…                                  |
| all 7 | `/pro/{sport}/edge-board` | config 308                        | alias                                   | **308** → `/edge-board/{sport}`                                               |
| NFL   | `/pro/nfl/boards`         | config 308                        | alias                                   | **308** → `/edge-board/nfl`                                                   |

Assemble/today JSON evidence is in §2.2 and Appendix A.

### 3.2 Fair Lines / KEI

Live customer KEI boards are `/pro/{sport}/fair-lines` for NFL, CFB, MLB, NBA, NHL, WNBA (`getKeiLinesBoardHref`). `/pro/{sport}/kei-lines` 308s to fair-lines for those six. NCAAM uses `/pro/kei-lines/ncaam` (file KEI). `/pro/kei-lines` is a Pro hub of sport cards.

| Sport       | Route                                           | Gating            | Data source (code)                                                                        | Unauth GET `2026-12-31 11:26:42 EST`                 |
| ----------- | ----------------------------------------------- | ----------------- | ----------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| multi       | `/pro/kei-lines`                                | Pro               | hub links only                                                                            | **200** Pro loading shell                            |
| NFL         | `/pro/nfl/fair-lines`                           | Pro + Coming Soon | `/api/nfl/fair-lines` → `MODEL_SERVICE_URL` NFL fair-lines; cert unbound                  | **200** Pro shell; document contains **Coming soon** |
| CFB         | `/pro/cfb/fair-lines`                           | Pro + Coming Soon | `/api/cfb/fair-lines`; code: model-service has no CFB fair-lines — honest empty when open | **200** Pro shell; **Coming soon** in document       |
| CBB         | `/pro/ncaam/fair-lines`                         | Pro               | `resolveKeiGames` / `getKeiLines` + tonight games; copy: not connected, do not invent     | **200** Pro shell                                    |
| NBA         | `/pro/nba/fair-lines`                           | Pro               | `fetchNbaFairLines` → `MODEL_SERVICE_URL`                                                 | **200** Pro shell                                    |
| MLB         | `/pro/mlb/fair-lines`                           | Pro               | `fetchMlbFairLines` → `MODEL_SERVICE_URL`                                                 | **200** Pro shell                                    |
| MLB         | `/pro/mlb/fair-lines?focus=run-line`            | Pro               | same board, run-line focus                                                                | **200** Pro shell                                    |
| NHL         | `/pro/nhl/fair-lines`                           | Pro               | `fetchNhlFairLines` → `MODEL_SERVICE_URL`; copy allows offseason empty                    | **200** Pro shell                                    |
| WNBA        | `/pro/wnba/fair-lines`                          | Pro               | `fetchWnbaFairLines` → `MODEL_SERVICE_URL`                                                | **200** Pro shell                                    |
| NFL         | `/pro/kei-lines/nfl`                            | config 307        | → fair-lines                                                                              | **307** → `/pro/nfl/fair-lines`                      |
| CFB–WNBA    | `/pro/kei-lines/{sport}`                        | Pro               | `getKeiLines(sport)` JSON pack; CFB Coming Soon chrome                                    | **200** Pro shell (CFB document **Coming soon**)     |
| CBB         | `/pro/ncaam/kei-lines`                          | —                 | **no page** (redirect list excludes ncaam)                                                | **404**                                              |
| ncaaf alias | `/pro/ncaaf/fair-lines`, `/pro/ncaaf/kei-lines` | config 308        | → CFB fair-lines                                                                          | **308**                                              |
| APIs        | `/api/{sport}/fair-lines`                       | Gate B / Pro      | model-service proxy                                                                       | **401** all sampled                                  |

### 3.3 Odds compare

**Code:** Public HTML `/odds/{sport}` + public JSON `/api/odds/{sport}/compare`. The Odds API (`the-odds-api.com`) via `getOddsApiKeys()`; 6h memory + Redis cache; designated 12 books. Empty payload if no keys or no mapped sport. **Does not require Railway** in code.

| Sport       | Route                       | Gating                      | Unauth GET `2026-12-31 11:26:42 EST`                 |
| ----------- | --------------------------- | --------------------------- | ---------------------------------------------------- |
| NFL (index) | `/odds`                     | Public; code redirect → nfl | **200** JS loading shell; **no HTTP redirect**       |
| NFL–WNBA    | `/odds/{sport}`             | Public HTML                 | **200** h1 “Compare Odds”; shell only                |
| NFL         | `/pro/nfl/odds`             | config 307                  | **307** → `/odds/nfl`                                |
| all 7       | `/api/odds/{sport}/compare` | Public JSON                 | **200** `rows: []`, `asOf: null`, 12 books `carried` |

Dec 31 is in-season for NBA, NHL, and CBB. Empty `rows` is a **verified production state**, not a calendar offseason explanation for those three. This audit does not read env/key names’ values.

### 3.4 Projections / fantasy / power ratings

| Sport    | Route                                                                                                   | Type        | Gating                          | Data source (code)                                                    | Unauth GET `2026-12-31 11:26:42 EST`               |
| -------- | ------------------------------------------------------------------------------------------------------- | ----------- | ------------------------------- | --------------------------------------------------------------------- | -------------------------------------------------- |
| multi    | `/pro/power-ratings`                                                                                    | projections | Pro                             | sport cards                                                           | **200** Pro shell                                  |
| NFL      | `/pro/power-ratings/nfl`                                                                                | projections | Pro + Coming Soon               | NFL power-ratings desk JSON / preseason fallback                      | **200** Pro shell; **Coming soon** in document     |
| CFB      | `/pro/power-ratings/cfb`                                                                                | projections | config 307                      | → `/pro/cfb/teams`                                                    | **307**                                            |
| CBB–WNBA | `/pro/power-ratings/{sport}`                                                                            | projections | Pro                             | `getPowerRatings` file path per sport                                 | **200** Pro shell                                  |
| NFL      | `/pro/nfl/projections`                                                                                  | projections | Pro                             | bundled 2026 preseason artifacts + player-season spine                | **200** Pro shell (large RSC payload ~127kB)       |
| CFB      | `/pro/cfb/projections`                                                                                  | projections | Pro                             | **bundled** `cfb-season-projections-2026.json` (no Railway in loader) | **200** Pro shell (~168kB)                         |
| CFB      | `/pro/cfb/futures`                                                                                      | projections | Pro                             | bundled CFB KEI futures pack + futures odds helper                    | **200** Pro shell (~226kB)                         |
| NBA      | `/pro/nba/fantasy`                                                                                      | projections | Pro                             | `fetchNbaFantasyBoard` → `MODEL_SERVICE_URL`                          | **200** Pro shell                                  |
| NHL      | `/pro/nhl/fantasy`                                                                                      | projections | Pro                             | `fetchNhlFantasyBoard` → `MODEL_SERVICE_URL`                          | **200** Pro shell                                  |
| WNBA     | `/pro/wnba/fantasy`                                                                                     | projections | Pro                             | `fetchWnbaFantasyBoard` → `MODEL_SERVICE_URL`                         | **200** Pro shell                                  |
| NFL      | `/pro/nfl/fantasy`                                                                                      | projections | config 307                      | in-season landing = DFS                                               | **307** → `/pro/nfl/dfs`                           |
| NFL      | `/pro/nfl/weekly-fantasy`, `/fantasy/draft`, `/mock`, `/builder`, `/pickem`, `/sleepers`, `/guillotine` | projections | Pro; pickem Coming Soon in page | preseason/DFS/packaged desks                                          | **200** Pro shell; pickem document **Coming soon** |

NFL projection/fantasy surfaces are **NFL model / spine** — out of scope for “paid without gated NFL model.”

CFB bundled projections/futures **do not call Railway** in the web loader. They still sit behind Pro layout and football public-number policy. Unauth GET did not render the table (loading shell only).

### 3.5 Desk / Insights

| Surface             | Route                                             | Gating                                                                                 | Data source (code)                                                                        | Unauth GET `2026-12-31 11:26:42 EST`                   |
| ------------------- | ------------------------------------------------- | -------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| This Week           | `/insights`                                       | Public; Pro notes teaser-only via `isEntitledProUser()` (preview override **ignored**) | `lib/insights/content/desk-notes.ts`                                                      | **200** populated; Open notes + Pro desk notes section |
| Doctrine index      | `/insights/doctrine`                              | Public                                                                                 | `doctrine.ts` (10 essays, all `tier: "free"`)                                             | **200** populated                                      |
| Doctrine article    | `/insights/doctrine/{slug}`                       | Public                                                                                 | same                                                                                      | **200** full essay (all 10 slugs)                      |
| By sport            | `/insights/sports`, `/insights/sports/{sport}`    | Public; Pro notes teaser                                                               | sport tags on notes/doctrine                                                              | **200** populated                                      |
| Free note           | `/insights/notes/nfl-week-premarket-disagreement` | Public (`tier: "free"`)                                                                | static                                                                                    | **200** full note (dated 2026-08-04)                   |
| Free note           | `/insights/notes/cfb-survivor-trap-spots`         | Public                                                                                 | static                                                                                    | **200** full note (dated 2026-08-05)                   |
| Pro note            | `/insights/notes/mlb-injury-reprice-logic`        | Public URL; body Pro                                                                   | static `tier: "pro"`                                                                      | **200** teaser + Pro desk / pricing copy               |
| Pro note            | `/insights/notes/nba-process-note-thin-slate`     | Public URL; body Pro                                                                   | static                                                                                    | **200** teaser                                         |
| Pro note            | `/insights/notes/cbb-market-vs-power`             | Public URL; body Pro                                                                   | static                                                                                    | **200** teaser                                         |
| Legacy slug         | `/insights/make-our-number-first`                 | Public redirect                                                                        | doctrine                                                                                  | **200** (RSC redirect; no HTTP Location)               |
| Desk handicaps      | `/pro/desk`, `/pro/desk/{slug}`                   | Pro                                                                                    | markdown `content/writers/desk-2026/` (NFL, CFB, NBA, MLB, WNBA; dated ~2026-08-30–09-01) | **200** Pro loading shell                              |
| NFL Club            | `/pro/nfl/club`                                   | Pro                                                                                    | club/camp desk                                                                            | **200** Pro shell; **Coming soon** in document         |
| NFL Camp            | `/pro/nfl/camp`                                   | config 307                                                                             | → club                                                                                    | **307**                                                |
| NFL news / previews | `/pro/nfl/news`, `/pro/nfl/previews`              | Pro                                                                                    | writer/content desks                                                                      | **200** Pro shell                                      |
| CFB previews        | `/pro/cfb/previews`                               | Pro                                                                                    | CFB preview content                                                                       | **200** Pro shell                                      |
| Launch notes        | `/pro/nfl/launch-notes`                           | **Pro public exception**                                                               | static                                                                                    | **200** populated “How to read the NFL desk”           |
| Model transparency  | `/pro/model-transparency`                         | **Pro public exception**                                                               | static hub + bundled NFL holdout report file                                              | **200** populated “Model Health & Governance”          |

Insights **already implements a free/Pro split** that does not use the NFL Edge Board flag and does not call Railway.

### 3.6 Record

| Sport                    | Route             | Gating             | Data source (code)                                                              | Unauth GET `2026-12-31 11:26:42 EST`           |
| ------------------------ | ----------------- | ------------------ | ------------------------------------------------------------------------------- | ---------------------------------------------- |
| NFL                      | `/record/nfl`     | Public             | `loadDeskRecord` season 2026 ledger (`data/desk-record`; files not listed here) | **200** “No tickets yet / Honest empty”        |
| CFB                      | `/record/cfb`     | Public             | same                                                                            | **200** “No tickets yet / Honest empty”        |
| NBA, MLB, NHL, WNBA, CBB | `/record/{sport}` | Public page exists | `RECORD_SPORTS = ["cfb","nfl"]` only                                            | **200** “Unknown sport token. Use CFB or NFL.” |

Not a paid numbers product in the current empty state. Trust/record chrome only.

### 3.7 Tools (and leftover shells)

| Surface                                                                                                                                   | Route                                                           | Gating                                                                     | Data source (code)                                                                            | Unauth GET `2026-12-31 11:26:42 EST`                                      |
| ----------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- | -------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| NFL wall chart                                                                                                                            | `/wall-chart/nfl-2026`                                          | Public                                                                     | static 2026 schedule component                                                                | **200** populated print chart                                             |
| CLV tracker                                                                                                                               | `/pro/clv-tracker`                                              | Pro                                                                        | bundled NFL CLV benchmark file                                                                | **200** Pro shell                                                         |
| Market dashboard                                                                                                                          | `/pro/market`                                                   | Pro                                                                        | **placeholder** (“Wire market data.”)                                                         | **200** Pro shell; “Shell placeholder” in document                        |
| Workflow                                                                                                                                  | `/pro/workflow`                                                 | Pro                                                                        | **placeholder**                                                                               | **200** Pro shell; “Shell placeholder”                                    |
| Prediction market                                                                                                                         | `/pro/prediction-market`                                        | Pro                                                                        | NFL fair-lines (model-service)                                                                | **200** Pro shell                                                         |
| Props center                                                                                                                              | `/pro/props-center`, `/pro/props`                               | Pro                                                                        | links to sport props                                                                          | **200** Pro shell                                                         |
| NFL survivor / DFS / game-boxes / line-curve / model / awards / injuries / teams / slate                                                  | `/pro/nfl/…`                                                    | Pro; slate Coming Soon while football numbers disabled                     | mix of model-service + bundled artifacts                                                      | **200** Pro shell; slate/club Coming soon in document                     |
| CFB model / project-game / conferences / teams / slate / line-curve                                                                       | `/pro/cfb/…`                                                    | Pro; teams Coming Soon in page                                             | bundled research + season-engine APIs (Gate B)                                                | **200** Pro shell; teams **Coming soon** in document                      |
| Shared `[sport]` tools: slate/today, execution, tracking, tempo, standings, stats, teams, injuries, depth-charts, rosters, goalies, props | `/pro/{sport}/…`                                                | Pro; tempo `notFound` unless ncaam/cfb; nfl/mlb edges have dedicated pages | tonight/assemble, model-service, team-research directories                                    | **200** Pro shell (404s not visible unauth except `/pro/ncaam/kei-lines`) |
| Pro hub                                                                                                                                   | `/pro`, `/pro/welcome`, `/pro/{sport}`, `/pro/{sport}/overview` | Pro (`/pro` code-redirects NFL overview)                                   | overview slate via `loadOverviewSlateGames` → assemble/tonight (football short-circuit empty) | **200** Pro shell; NFL/CFB overview documents contain **Coming soon**     |

### 3.8 Site chrome (not the paid board; inventoried because customers hit them)

| Route                                                                     | Gating                                            | Unauth GET `2026-12-31 11:26:42 EST`              |
| ------------------------------------------------------------------------- | ------------------------------------------------- | ------------------------------------------------- |
| `/`                                                                       | Public                                            | **200** populated marketing; CFB Coming soon card |
| `/about`, `/methodology`, `/disclaimer`, `/privacy`, `/terms`, `/contact` | Public                                            | **200** populated legal/trust copy                |
| `/pricing`                                                                | Public (owned by a parallel job — **not edited**) | **200** Free vs Pro pricing copy                  |
| `/auth/signin`, `/auth/signup`                                            | Public                                            | **200** JS loading shell                          |

`/dev/edge-board-mobile-qa` exists in the tree; not treated as a customer surface.

---

## 4. Sport × type matrix (customer URL exists?)

Legend: **P** public HTML · **$** Pro layout · **CS** Coming soon on unauth document or football 503 · **E** honest empty / 0 rows · **L** shell loading (assemble 401 or empty compare) · **T** Insights teaser · **404** missing.

| Type            | NFL                   | CFB              | CBB                                                        | NBA                   | MLB                   | NHL                    | WNBA            |
| --------------- | --------------------- | ---------------- | ---------------------------------------------------------- | --------------------- | --------------------- | ---------------------- | --------------- |
| Edge Board      | P+CS                  | P+CS             | P+L                                                        | P+L                   | P+L                   | P+L                    | P+L             |
| Fair Lines      | $+CS                  | $+CS             | $                                                          | $                     | $                     | $                      | $               |
| KEI hub/board   | $+CS                  | $+CS             | $ (`/pro/kei-lines/ncaam`); `/pro/ncaam/kei-lines` **404** | $ → fair              | $ → fair              | $ → fair               | $ → fair        |
| Odds compare    | P+E                   | P+E              | P+E                                                        | P+E                   | P+E                   | P+E                    | P+E             |
| Projections     | $ (NFL spine)         | $ bundled        | $ power-ratings file                                       | $ fantasy MS          | —                     | $ fantasy MS           | $ fantasy MS    |
| Desk / Insights | P notes + $ desk      | P notes + $ desk | P Pro-note T                                               | P Pro-note T + $ desk | P Pro-note T + $ desk | $ desk (no sport note) | $ desk          |
| Record          | P+E                   | P+E              | P unknown-sport                                            | P unknown-sport       | P unknown-sport       | P unknown-sport        | P unknown-sport |
| Tools           | $ + public wall chart | $                | $ tempo                                                    | $                     | $ edges desk          | $ goalies              | $               |

MS = `MODEL_SERVICE_URL` (Railway). Bundled = JSON shipped in `apps/web`.

---

## 5. Recommendations (not GET facts)

The following is judgment for paid-launch sequencing. It does **not** change flags, claim performance, or authorize Railway.

**What cannot be the Dec 31 paid SKU**

- NFL Edge Board, NFL Fair/KEI, NFL edges, NFL power ratings, NFL slate — Coming Soon + NFL NO-GO.
- CFB Edge Board / CFB Fair/KEI public numbers — Coming Soon; flag stays false.
- Any board whose numbers require entitled `assemble` **and** a live model-service, while Railway is offline.
- Placeholder shells (`/pro/market`, `/pro/workflow`).
- Empty Odds compare (`rows: []`) and empty record ledgers — not payable as “the numbers product.”
- Wall chart — useful free lead magnet; not a subscription reason.

**What could support a paid tier without the gated NFL model**

Ranked in §6. Supporting notes:

- Insights already has a paywall primitive (`isEntitledProUser`, Pro teasers) that is independent of Edge Board flags and Railway.
- Odds compare is architected as a public, Odds-API-only board. If `rows` were non-empty, it would be a live multi-book surface without NFL KEI.
- Non-football Edge Board HTML is already the product identity. Filling it requires Gate B (sell Pro) **plus** a working assemble path (Odds ± KEI). KEI for NBA/NHL/WNBA/MLB is model-service. NCAAM KEI is file-based in code (`kei_lines_ncaam.json`) and could theoretically assemble without Railway **if** Odds rows exist and Gate B is satisfied.
- CFB bundled projections/futures are file-backed in the Next app (no Railway in the loader) but are football research, Pro-gated, and must not be confused with a public CFB Edge Board CLEAR.

---

## 6. Top 3 launch-surface candidates (without gated NFL model)

### #1 Insights — Doctrine + Pro desk notes

|                                     |                                                                                                                                                                                                                                                                                                    |
| ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Why**                             | Only customer surface that is **populated today** for anonymous users **and** already splits Free vs Pro **without** NFL assemble, Fair Lines cert, or Railway. Doctrine (10) is full-text. Two free notes render fully. Three Pro notes render as teasers. Pricing page copy already points here. |
| **Routes**                          | `/insights`, `/insights/doctrine/*`, `/insights/notes/*`, `/insights/sports/*`                                                                                                                                                                                                                     |
| **Would I pay for this URL today?** | **Not as the whole product.** The library is thin and dated (desk notes `updatedAt` 2026-08-04 … 2026-08-06). It can **anchor** a paid SKU (process/desk) while boards are dark.                                                                                                                   |
| **Blockers**                        | (1) Cadence: need a current weekly Pro set, not August teasers. (2) Volume: 3 Pro notes is not a desk. (3) No live numbers — buyers who want a board will bounce. (4) Pro notes are URL-guessable; confirm teaser-only is enough (GET showed teaser, not a 401).                                   |

### #2 Odds Compare — NBA / NHL / CBB first

|                                     |                                                                                                                                                                                                                                                                                                                                                 |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Why**                             | Public, multi-sport, **code path does not use the NFL model or Railway**. In-season sports on this date (NBA, NHL, CBB) are the natural demo. HTML shell is live (`h1` Compare Odds). JSON is already public 200.                                                                                                                               |
| **Routes**                          | `/odds/nba`, `/odds/nhl`, `/odds/ncaam` (NFL/CFB/MLB/WNBA same shell; NFL not required)                                                                                                                                                                                                                                                         |
| **Would I pay for this URL today?** | **No.** `GET /api/odds/{sport}/compare` returned **0 rows, `asOf: null`** for every sport including in-season ones. A 12-book header with no games is not a paid board.                                                                                                                                                                         |
| **Blockers**                        | (1) Non-empty `rows` + honest `asOf` on www (Odds keys/cache/upstream — values not read). (2) Empty-state copy must stay honest (no invented lines). (3) KEI highlight column will stay empty until assemble/fair-lines are entitled and fed — ship as **books-only** if selling before KEI. (4) Index `/odds` should HTTP-redirect for non-JS. |

### #3 Non-football Edge Board — NBA, NHL, NCAAM (paid Gate B)

|                                     |                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Why**                             | This is the URL the homepage and Insights already sell (“Today’s Edge Board”). Shells for NBA/NHL/NCAAM **200** with real sport chrome. Assemble is already **not public** (401) — i.e. the paid door exists. NCAAM KEI is file-based in code (no NFL model). NBA/NHL KEI need model-service, **not** the NFL CLEAR.                                                                                                                                                                 |
| **Routes**                          | `/edge-board/nba`, `/edge-board/nhl`, `/edge-board/ncaam` + Pro entitlement to `/api/edge-board/{sport}/assemble`                                                                                                                                                                                                                                                                                                                                                                    |
| **Would I pay for this URL today?** | **No.** Unauth users see **Loading board… / as-of unavailable**. Assemble is 401. Railway is offline, so NBA/NHL KEI join cannot populate even for an entitled session. Odds-only fill is also empty (compare `rows: []`).                                                                                                                                                                                                                                                           |
| **Blockers**                        | (1) Working assemble for at least one non-football sport with non-empty games + as-of. (2) Owner choice: restore model-service for NBA/NHL/NCAAM **without** NFL CLEAR / without flipping football Coming Soon. (3) Sell Pro (HTTP-visible gate) so 401 is a paywall, not a broken board. (4) Do not flip `NFL_EDGE_BOARD_PUBLIC_ENABLED` / `CFB_EDGE_BOARD_PUBLIC_ENABLED`. (5) `/edge-board` index should HTTP-redirect to a **non-Coming-soon** sport if that is the public demo. |

**Not in the top 3 (and why):** NFL/CFB boards (NO-GO / Coming Soon); Fair Lines (Pro + Railway + football CS); Record (empty); Wall chart (free accessory); Desk handicaps (Pro, stale Aug–Sep packages, no live board); CFB bundled projections (file-backed but football + Pro-only + not a daily board); placeholders.

---

## 7. Owner decisions (exact choices)

These are binary/product choices this audit cannot make. Defaults in parentheses are **not** authorizations.

1. **Paid SKU for Jan launch without NFL CLEAR:** Insights-only **vs** Insights + Odds-when-rows **vs** wait for a non-football Edge Board. (Audit rank: Insights first.)
2. **Football public flags:** keep `NFL_EDGE_BOARD_PUBLIC_ENABLED` and `CFB_EDGE_BOARD_PUBLIC_ENABLED` **false** (this brief: must stay false).
3. **Railway / model-service:** remain offline **vs** restore **non-NFL** fair-lines only (NBA/NHL/WNBA/MLB/NCAAM) under a later independent CLEAR. This audit did not restore anything.
4. **Odds empty `rows`:** treat as launch blocker for candidate #2 **vs** accept books-header-only (not recommended).
5. **Pro gate HTTP behavior:** leave RSC 200 loading shell **vs** require HTTP 307/401 so anonymous GET evidence matches the paywall story.
6. **`/pro/ncaam/kei-lines`:** leave **404** **vs** add the same 308 used for the other six sports → `/pro/ncaam/fair-lines` or `/pro/kei-lines/ncaam`.
7. **`/record/{nba,mlb,…}`:** keep “unknown sport” **vs** 404 **vs** “not tracked.”
8. **`OPEN_ACCESS_PREVIEW`:** confirm production remains fail-closed (this audit did not read env values; Pro HTML still contained signin callback, which is consistent with preview **off**).
9. **NFL wall chart / model-transparency:** keep public as trust/lead-gen **vs** move behind Pro. (Not a paid board.)

---

## 8. Out of scope / not done

- No sign-in, no credentials, no secret headers, no `.env` reads.
- No Railway list/restart/deploy; model-service hosts not fetched.
- No flag edits; Coming Soon left ON.
- No edits to Stripe billing, pricing/legal/trust pages, SEO/sitemap/robots, C10 caller files, `docs/security/C10_GATE_B_CLOSURE_*`, production-smoke, or CFB soak CI.
- No sealed-season or `data/` writes.
- No performance, ROI, or “beats Vegas” claims.

---

## Appendix A — Every probed URL (unauth GET)

Timestamp for **every row** below: **2026-12-31 11:26:42 EST**. Base: `https://www.kosedge.com`. First-hop status (redirects not followed unless noted). `Location` is the first hop. No credentials sent.

| URL                                                                      | Status | Location               | Body (unauth)                                                                            |  Bytes |
| ------------------------------------------------------------------------ | -----: | ---------------------- | ---------------------------------------------------------------------------------------- | -----: |
| `https://www.kosedge.com/`                                               |    200 | `—`                    | Coming soon (h1: Built on Data, Driven by Edge.)                                         |  36132 |
| `https://www.kosedge.com/about`                                          |    200 | `—`                    | HTML 200; h1=About KosEdge                                                               |  36755 |
| `https://www.kosedge.com/methodology`                                    |    200 | `—`                    | empty-copy match; h1=Methodology                                                         |  46460 |
| `https://www.kosedge.com/disclaimer`                                     |    200 | `—`                    | HTML 200; h1=Disclaimer                                                                  |  30042 |
| `https://www.kosedge.com/privacy`                                        |    200 | `—`                    | HTML 200; h1=Privacy Policy                                                              |  30479 |
| `https://www.kosedge.com/terms`                                          |    200 | `—`                    | HTML 200; h1=Terms of Service                                                            |  34720 |
| `https://www.kosedge.com/contact`                                        |    200 | `—`                    | HTML 200; h1=Contact                                                                     |  24882 |
| `https://www.kosedge.com/pricing`                                        |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 29093 bytes                                          |  29093 |
| `https://www.kosedge.com/auth/signin`                                    |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 16045 bytes                                          |  16045 |
| `https://www.kosedge.com/auth/signup`                                    |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 16045 bytes                                          |  16045 |
| `https://www.kosedge.com/edge-board`                                     |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 16430 bytes                                          |  16430 |
| `https://www.kosedge.com/edge-board/nfl`                                 |    200 | `—`                    | Coming soon (h1: Coming soon)                                                            |  28018 |
| `https://www.kosedge.com/pro/nfl/edge-board`                             |    308 | `/edge-board/nfl`      | HTTP 308 → /edge-board/nfl                                                               |     49 |
| `https://www.kosedge.com/edge-board/cfb`                                 |    200 | `—`                    | Coming soon (h1: Coming soon)                                                            |  28338 |
| `https://www.kosedge.com/pro/cfb/edge-board`                             |    308 | `/edge-board/cfb`      | HTTP 308 → /edge-board/cfb                                                               |     49 |
| `https://www.kosedge.com/edge-board/ncaam`                               |    200 | `—`                    | HTML 200; h1=College Basketball Edge Board                                               |  28860 |
| `https://www.kosedge.com/pro/ncaam/edge-board`                           |    308 | `/edge-board/ncaam`    | HTTP 308 → /edge-board/ncaam                                                             |     51 |
| `https://www.kosedge.com/edge-board/nba`                                 |    200 | `—`                    | HTML 200; h1=NBA Edge Board                                                              |  28758 |
| `https://www.kosedge.com/pro/nba/edge-board`                             |    308 | `/edge-board/nba`      | HTTP 308 → /edge-board/nba                                                               |     49 |
| `https://www.kosedge.com/edge-board/mlb`                                 |    200 | `—`                    | HTML 200; h1=MLB Edge Board                                                              |  29064 |
| `https://www.kosedge.com/pro/mlb/edge-board`                             |    308 | `/edge-board/mlb`      | HTTP 308 → /edge-board/mlb                                                               |     49 |
| `https://www.kosedge.com/edge-board/nhl`                                 |    200 | `—`                    | HTML 200; h1=NHL Edge Board                                                              |  28766 |
| `https://www.kosedge.com/pro/nhl/edge-board`                             |    308 | `/edge-board/nhl`      | HTTP 308 → /edge-board/nhl                                                               |     49 |
| `https://www.kosedge.com/edge-board/wnba`                                |    200 | `—`                    | HTML 200; h1=WNBA Edge Board                                                             |  28785 |
| `https://www.kosedge.com/pro/wnba/edge-board`                            |    308 | `/edge-board/wnba`     | HTTP 308 → /edge-board/wnba                                                              |     50 |
| `https://www.kosedge.com/pro/nfl/boards`                                 |    308 | `/edge-board/nfl`      | HTTP 308 → /edge-board/nfl                                                               |     49 |
| `https://www.kosedge.com/odds`                                           |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 16394 bytes                                          |  16394 |
| `https://www.kosedge.com/odds/nfl`                                       |    200 | `—`                    | HTML 200; h1=Compare Odds                                                                |  25843 |
| `https://www.kosedge.com/odds/cfb`                                       |    200 | `—`                    | HTML 200; h1=Compare Odds                                                                |  26170 |
| `https://www.kosedge.com/odds/ncaam`                                     |    200 | `—`                    | HTML 200; h1=Compare Odds                                                                |  26203 |
| `https://www.kosedge.com/odds/nba`                                       |    200 | `—`                    | HTML 200; h1=Compare Odds                                                                |  26129 |
| `https://www.kosedge.com/odds/mlb`                                       |    200 | `—`                    | HTML 200; h1=Compare Odds                                                                |  26435 |
| `https://www.kosedge.com/odds/nhl`                                       |    200 | `—`                    | HTML 200; h1=Compare Odds                                                                |  26137 |
| `https://www.kosedge.com/odds/wnba`                                      |    200 | `—`                    | HTML 200; h1=Compare Odds                                                                |  26148 |
| `https://www.kosedge.com/pro/nfl/odds`                                   |    307 | `/odds/nfl`            | HTTP 307 → /odds/nfl                                                                     |     43 |
| `https://www.kosedge.com/record/nfl`                                     |    200 | `—`                    | empty-copy match; h1=NFL record                                                          |  26000 |
| `https://www.kosedge.com/record/cfb`                                     |    200 | `—`                    | empty-copy match; h1=College Football record                                             |  26104 |
| `https://www.kosedge.com/record/nba`                                     |    200 | `—`                    | HTML 200; h1=NBA record                                                                  |  25420 |
| `https://www.kosedge.com/record/mlb`                                     |    200 | `—`                    | HTML 200; h1=MLB record                                                                  |  25420 |
| `https://www.kosedge.com/record/nhl`                                     |    200 | `—`                    | HTML 200; h1=NHL record                                                                  |  25420 |
| `https://www.kosedge.com/record/wnba`                                    |    200 | `—`                    | HTML 200; h1=WNBA record                                                                 |  25428 |
| `https://www.kosedge.com/record/ncaam`                                   |    200 | `—`                    | HTML 200; h1=College Basketball record                                                   |  25514 |
| `https://www.kosedge.com/wall-chart/nfl-2026`                            |    200 | `—`                    | HTML 200; title=2026 NFL Wall Chart • Kos Edge Analytics; 75577 bytes                    |  75577 |
| `https://www.kosedge.com/insights`                                       |    200 | `—`                    | HTML 200; h1=This Week                                                                   |  40856 |
| `https://www.kosedge.com/insights/doctrine`                              |    200 | `—`                    | HTML 200; h1=Doctrine                                                                    |  46929 |
| `https://www.kosedge.com/insights/sports`                                |    200 | `—`                    | HTML 200; h1=By Sport                                                                    |  26085 |
| `https://www.kosedge.com/insights/sports/nfl`                            |    200 | `—`                    | HTML 200; h1=By Sport                                                                    |  28375 |
| `https://www.kosedge.com/insights/sports/cfb`                            |    200 | `—`                    | HTML 200; h1=By Sport                                                                    |  28451 |
| `https://www.kosedge.com/insights/sports/ncaam`                          |    200 | `—`                    | HTML 200; h1=By Sport                                                                    |  28804 |
| `https://www.kosedge.com/insights/sports/nba`                            |    200 | `—`                    | HTML 200; h1=By Sport                                                                    |  28781 |
| `https://www.kosedge.com/insights/sports/mlb`                            |    200 | `—`                    | HTML 200; h1=By Sport                                                                    |  31906 |
| `https://www.kosedge.com/insights/sports/nhl`                            |    200 | `—`                    | HTML 200; h1=By Sport                                                                    |  26237 |
| `https://www.kosedge.com/insights/sports/wnba`                           |    200 | `—`                    | HTML 200; h1=By Sport                                                                    |  26255 |
| `https://www.kosedge.com/insights/doctrine/make-our-number-first`        |    200 | `—`                    | HTML 200; h1=Make Our Number First                                                       |  27234 |
| `https://www.kosedge.com/insights/doctrine/model-vs-kei-vs-market`       |    200 | `—`                    | HTML 200; h1=Model vs KEI vs Market                                                      |  27515 |
| `https://www.kosedge.com/insights/doctrine/threshold-discipline`         |    200 | `—`                    | HTML 200; h1=Threshold Discipline                                                        |  27098 |
| `https://www.kosedge.com/insights/doctrine/clv-is-a-diagnostic`          |    200 | `—`                    | HTML 200; h1=CLV Is a Diagnostic                                                         |  27533 |
| `https://www.kosedge.com/insights/doctrine/information-has-tiers`        |    200 | `—`                    | HTML 200; h1=Information Has Tiers                                                       |  27281 |
| `https://www.kosedge.com/insights/doctrine/price-matters`                |    200 | `—`                    | HTML 200; h1=Price Matters                                                               |  26540 |
| `https://www.kosedge.com/insights/doctrine/bankroll-and-variance`        |    200 | `—`                    | HTML 200; h1=Bankroll and Variance                                                       |  26918 |
| `https://www.kosedge.com/insights/doctrine/no-forced-action`             |    200 | `—`                    | HTML 200; h1=No Forced Action                                                            |  26083 |
| `https://www.kosedge.com/insights/doctrine/process-over-outcomes`        |    200 | `—`                    | HTML 200; h1=Process Over Outcomes                                                       |  26100 |
| `https://www.kosedge.com/insights/doctrine/from-simulation-to-price`     |    200 | `—`                    | HTML 200; h1=From Simulation to Price                                                    |  27878 |
| `https://www.kosedge.com/insights/notes/nfl-week-premarket-disagreement` |    200 | `—`                    | HTML 200; h1=NFL: Where Market and Fair Still Disagree                                   |  30690 |
| `https://www.kosedge.com/insights/notes/cfb-survivor-trap-spots`         |    200 | `—`                    | HTML 200; h1=CFB: Survivor Trap Spots on the Chalk                                       |  30470 |
| `https://www.kosedge.com/insights/notes/mlb-injury-reprice-logic`        |    200 | `—`                    | HTML 200; h1=MLB: Injury Reprice Without Chasing Steam                                   |  26054 |
| `https://www.kosedge.com/insights/notes/nba-process-note-thin-slate`     |    200 | `—`                    | HTML 200; h1=NBA: Thin Slate, Full Process                                               |  25729 |
| `https://www.kosedge.com/insights/notes/cbb-market-vs-power`             |    200 | `—`                    | HTML 200; h1=CBB: Power vs Market Early Tells                                            |  25877 |
| `https://www.kosedge.com/insights/make-our-number-first`                 |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 19888 bytes                                          |  19888 |
| `https://www.kosedge.com/pro/nfl/launch-notes`                           |    200 | `—`                    | HTML 200; h1=How to read the NFL desk                                                    |  30708 |
| `https://www.kosedge.com/pro/model-transparency`                         |    200 | `—`                    | empty-copy match; h1=Model Health &amp; Governance                                       |  87297 |
| `https://www.kosedge.com/pro`                                            |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 21914 bytes                                          |  21914 |
| `https://www.kosedge.com/pro/welcome`                                    |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 43302 bytes                                          |  43302 |
| `https://www.kosedge.com/pro/nfl`                                        |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 23358 bytes                                          |  23358 |
| `https://www.kosedge.com/pro/nfl/overview`                               |    200 | `—`                    | Coming soon in document                                                                  |  49796 |
| `https://www.kosedge.com/pro/cfb`                                        |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 23358 bytes                                          |  23358 |
| `https://www.kosedge.com/pro/cfb/overview`                               |    200 | `—`                    | Coming soon in document                                                                  |  60421 |
| `https://www.kosedge.com/pro/ncaam`                                      |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 23366 bytes                                          |  23366 |
| `https://www.kosedge.com/pro/ncaam/overview`                             |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 44325 bytes                                          |  44325 |
| `https://www.kosedge.com/pro/nba`                                        |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 23358 bytes                                          |  23358 |
| `https://www.kosedge.com/pro/nba/overview`                               |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 47860 bytes                                          |  47860 |
| `https://www.kosedge.com/pro/mlb`                                        |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 23358 bytes                                          |  23358 |
| `https://www.kosedge.com/pro/mlb/overview`                               |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 47259 bytes                                          |  47259 |
| `https://www.kosedge.com/pro/nhl`                                        |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 23358 bytes                                          |  23358 |
| `https://www.kosedge.com/pro/nhl/overview`                               |    200 | `—`                    | empty-copy match; h1=—                                                                   |  46284 |
| `https://www.kosedge.com/pro/wnba`                                       |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 23362 bytes                                          |  23362 |
| `https://www.kosedge.com/pro/wnba/overview`                              |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 48553 bytes                                          |  48553 |
| `https://www.kosedge.com/pro/kei-lines`                                  |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 27157 bytes                                          |  27157 |
| `https://www.kosedge.com/pro/nfl/fair-lines`                             |    200 | `—`                    | Coming soon in document                                                                  |  26909 |
| `https://www.kosedge.com/pro/nfl/kei-lines`                              |    308 | `/pro/nfl/fair-lines`  | HTTP 308 → /pro/nfl/fair-lines                                                           |     53 |
| `https://www.kosedge.com/pro/kei-lines/nfl`                              |    307 | `/pro/nfl/fair-lines`  | HTTP 307 → /pro/nfl/fair-lines                                                           |     53 |
| `https://www.kosedge.com/pro/cfb/fair-lines`                             |    200 | `—`                    | Coming soon in document                                                                  |  26648 |
| `https://www.kosedge.com/pro/cfb/kei-lines`                              |    308 | `/pro/cfb/fair-lines`  | HTTP 308 → /pro/cfb/fair-lines                                                           |     53 |
| `https://www.kosedge.com/pro/kei-lines/cfb`                              |    200 | `—`                    | Coming soon in document                                                                  |  25697 |
| `https://www.kosedge.com/pro/ncaam/fair-lines`                           |    200 | `—`                    | empty-copy match; h1=—                                                                   |  28324 |
| `https://www.kosedge.com/pro/ncaam/kei-lines`                            |    404 | `—`                    | 404 not found                                                                            |  18649 |
| `https://www.kosedge.com/pro/kei-lines/ncaam`                            |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 25917 bytes                                          |  25917 |
| `https://www.kosedge.com/pro/nba/fair-lines`                             |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 27386 bytes                                          |  27386 |
| `https://www.kosedge.com/pro/nba/kei-lines`                              |    308 | `/pro/nba/fair-lines`  | HTTP 308 → /pro/nba/fair-lines                                                           |     53 |
| `https://www.kosedge.com/pro/kei-lines/nba`                              |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 25780 bytes                                          |  25780 |
| `https://www.kosedge.com/pro/mlb/fair-lines`                             |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 28203 bytes                                          |  28203 |
| `https://www.kosedge.com/pro/mlb/kei-lines`                              |    308 | `/pro/mlb/fair-lines`  | HTTP 308 → /pro/mlb/fair-lines                                                           |     53 |
| `https://www.kosedge.com/pro/kei-lines/mlb`                              |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 25780 bytes                                          |  25780 |
| `https://www.kosedge.com/pro/nhl/fair-lines`                             |    200 | `—`                    | empty-copy match; h1=—                                                                   |  28360 |
| `https://www.kosedge.com/pro/nhl/kei-lines`                              |    308 | `/pro/nhl/fair-lines`  | HTTP 308 → /pro/nhl/fair-lines                                                           |     53 |
| `https://www.kosedge.com/pro/kei-lines/nhl`                              |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 25780 bytes                                          |  25780 |
| `https://www.kosedge.com/pro/wnba/fair-lines`                            |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 27395 bytes                                          |  27395 |
| `https://www.kosedge.com/pro/wnba/kei-lines`                             |    308 | `/pro/wnba/fair-lines` | HTTP 308 → /pro/wnba/fair-lines                                                          |     54 |
| `https://www.kosedge.com/pro/kei-lines/wnba`                             |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 25791 bytes                                          |  25791 |
| `https://www.kosedge.com/pro/ncaaf/fair-lines`                           |    308 | `/pro/cfb/fair-lines`  | HTTP 308 → /pro/cfb/fair-lines                                                           |     53 |
| `https://www.kosedge.com/pro/ncaaf/kei-lines`                            |    308 | `/pro/cfb/fair-lines`  | HTTP 308 → /pro/cfb/fair-lines                                                           |     53 |
| `https://www.kosedge.com/pro/mlb/fair-lines?focus=run-line`              |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 28257 bytes                                          |  28257 |
| `https://www.kosedge.com/pro/nfl/edges`                                  |    200 | `—`                    | Coming soon in document                                                                  |  26890 |
| `https://www.kosedge.com/pro/cfb/edges`                                  |    200 | `—`                    | Coming soon in document                                                                  |  26623 |
| `https://www.kosedge.com/pro/ncaam/edges`                                |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 27828 bytes                                          |  27828 |
| `https://www.kosedge.com/pro/nba/edges`                                  |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 27772 bytes                                          |  27772 |
| `https://www.kosedge.com/pro/mlb/edges`                                  |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 30053 bytes                                          |  30053 |
| `https://www.kosedge.com/pro/nhl/edges`                                  |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 27772 bytes                                          |  27772 |
| `https://www.kosedge.com/pro/wnba/edges`                                 |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 27784 bytes                                          |  27784 |
| `https://www.kosedge.com/pro/power-ratings`                              |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 27227 bytes                                          |  27227 |
| `https://www.kosedge.com/pro/power-ratings/nfl`                          |    200 | `—`                    | Coming soon in document                                                                  |  25665 |
| `https://www.kosedge.com/pro/power-ratings/cfb`                          |    307 | `/pro/cfb/teams`       | HTTP 307 → /pro/cfb/teams                                                                |     48 |
| `https://www.kosedge.com/pro/power-ratings/ncaam`                        |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 26190 bytes                                          |  26190 |
| `https://www.kosedge.com/pro/power-ratings/nba`                          |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 26135 bytes                                          |  26135 |
| `https://www.kosedge.com/pro/power-ratings/mlb`                          |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 26135 bytes                                          |  26135 |
| `https://www.kosedge.com/pro/power-ratings/nhl`                          |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 26135 bytes                                          |  26135 |
| `https://www.kosedge.com/pro/power-ratings/wnba`                         |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 26144 bytes                                          |  26144 |
| `https://www.kosedge.com/pro/nfl/projections`                            |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 127293 bytes                                         | 127293 |
| `https://www.kosedge.com/pro/cfb/projections`                            |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 168199 bytes                                         | 168199 |
| `https://www.kosedge.com/pro/cfb/futures`                                |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 226147 bytes                                         | 226147 |
| `https://www.kosedge.com/pro/nba/fantasy`                                |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 27771 bytes                                          |  27771 |
| `https://www.kosedge.com/pro/nhl/fantasy`                                |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 27018 bytes                                          |  27018 |
| `https://www.kosedge.com/pro/wnba/fantasy`                               |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 27803 bytes                                          |  27803 |
| `https://www.kosedge.com/pro/nfl/fantasy`                                |    307 | `/pro/nfl/dfs`         | HTTP 307 → /pro/nfl/dfs                                                                  |     46 |
| `https://www.kosedge.com/pro/nfl/weekly-fantasy`                         |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 167943 bytes                                         | 167943 |
| `https://www.kosedge.com/pro/nfl/fantasy/draft`                          |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 641456 bytes                                         | 641456 |
| `https://www.kosedge.com/pro/nfl/fantasy/mock`                           |    200 | `—`                    | HTML 200; title=NFL mock drafts are over • Kos Edge Analytics; 25452 bytes               |  25452 |
| `https://www.kosedge.com/pro/nfl/fantasy/builder`                        |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 753485 bytes                                         | 753485 |
| `https://www.kosedge.com/pro/nfl/fantasy/pickem`                         |    200 | `—`                    | Coming soon in document                                                                  |  27016 |
| `https://www.kosedge.com/pro/nfl/fantasy/sleepers`                       |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 157688 bytes                                         | 157688 |
| `https://www.kosedge.com/pro/nfl/fantasy/guillotine`                     |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 46141 bytes                                          |  46141 |
| `https://www.kosedge.com/pro/desk`                                       |    200 | `—`                    | HTML 200; title=Desk Handicaps • Kos Edge Analytics; 47202 bytes                         |  47202 |
| `https://www.kosedge.com/pro/desk/wnba-min-current-20260901-avery-cole`  |    200 | `—`                    | HTML 200; title=Minnesota Lynx: Collier flies. The other four don’t. • Kos Edge Analyti… |  35478 |
| `https://www.kosedge.com/pro/desk/cfb-week1-p4-20260831-jordan-ellison`  |    200 | `—`                    | HTML 200; title=Week 1 P4 + ND — PLAY the three; Pass every total • Kos Edge Analytics;… |  44218 |
| `https://www.kosedge.com/pro/desk/gb-min-week1-casey-voss`               |    200 | `—`                    | HTML 200; title=Green Bay at Minnesota, Week 1: the spread moved; Jacobs just did too •… |  39327 |
| `https://www.kosedge.com/pro/desk/gsv-por-aug30-avery-cole`              |    200 | `—`                    | HTML 200; title=Valkyries at Fire: The scorers left. The number didn’t. • Kos Edge Anal… |  35500 |
| `https://www.kosedge.com/pro/desk/cin-chc-aug30-taylor-brooks`           |    200 | `—`                    | HTML 200; title=Burns is the reset. Saturday is not a total. • Kos Edge Analytics; 4027… |  40270 |
| `https://www.kosedge.com/pro/nfl/club`                                   |    200 | `—`                    | Coming soon in document                                                                  | 234128 |
| `https://www.kosedge.com/pro/nfl/camp`                                   |    307 | `/pro/nfl/club`        | HTTP 307 → /pro/nfl/club                                                                 |     47 |
| `https://www.kosedge.com/pro/nfl/news`                                   |    200 | `—`                    | HTML 200; title=NFL News &amp; Updates • Kos Edge Analytics; 33536 bytes                 |  33536 |
| `https://www.kosedge.com/pro/nfl/previews`                               |    200 | `—`                    | HTML 200; title=NFL 2026 Season Previews • Kos Edge Analytics; 73827 bytes               |  73827 |
| `https://www.kosedge.com/pro/cfb/previews`                               |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 33723 bytes                                          |  33723 |
| `https://www.kosedge.com/pro/articles/sample`                            |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 23076 bytes                                          |  23076 |
| `https://www.kosedge.com/pro/clv-tracker`                                |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 31796 bytes                                          |  31796 |
| `https://www.kosedge.com/pro/market`                                     |    200 | `—`                    | empty-copy match; h1=—                                                                   |  23349 |
| `https://www.kosedge.com/pro/prediction-market`                          |    200 | `—`                    | empty-copy match; h1=—                                                                   |  27378 |
| `https://www.kosedge.com/pro/props-center`                               |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 25728 bytes                                          |  25728 |
| `https://www.kosedge.com/pro/props`                                      |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 25640 bytes                                          |  25640 |
| `https://www.kosedge.com/pro/workflow`                                   |    200 | `—`                    | empty-copy match; h1=—                                                                   |  23349 |
| `https://www.kosedge.com/pro/nfl/survivor`                               |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 28355 bytes                                          |  28355 |
| `https://www.kosedge.com/pro/nfl/dfs`                                    |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 27502 bytes                                          |  27502 |
| `https://www.kosedge.com/pro/nfl/game-boxes`                             |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 77182 bytes                                          |  77182 |
| `https://www.kosedge.com/pro/nfl/line-curve`                             |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 27846 bytes                                          |  27846 |
| `https://www.kosedge.com/pro/cfb/line-curve`                             |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 28510 bytes                                          |  28510 |
| `https://www.kosedge.com/pro/nfl/model`                                  |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 27968 bytes                                          |  27968 |
| `https://www.kosedge.com/pro/cfb/model`                                  |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 224277 bytes                                         | 224277 |
| `https://www.kosedge.com/pro/cfb/project-game`                           |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 61726 bytes                                          |  61726 |
| `https://www.kosedge.com/pro/cfb/conferences`                            |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 31662 bytes                                          |  31662 |
| `https://www.kosedge.com/pro/cfb/teams`                                  |    200 | `—`                    | Coming soon in document                                                                  |  27125 |
| `https://www.kosedge.com/pro/cfb/slate`                                  |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 214852 bytes                                         | 214852 |
| `https://www.kosedge.com/pro/nfl/awards`                                 |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 26734 bytes                                          |  26734 |
| `https://www.kosedge.com/pro/nfl/injuries`                               |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 36658 bytes                                          |  36658 |
| `https://www.kosedge.com/pro/nfl/player-previews`                        |    200 | `—`                    | HTML 200; title=NFL Player Previews • Kos Edge Analytics; 31342 bytes                    |  31342 |
| `https://www.kosedge.com/pro/nfl/teams`                                  |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 104576 bytes                                         | 104576 |
| `https://www.kosedge.com/pro/nfl/slate/today`                            |    200 | `—`                    | Coming soon in document                                                                  |  27127 |
| `https://www.kosedge.com/pro/nfl/execution`                              |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 28814 bytes                                          |  28814 |
| `https://www.kosedge.com/pro/nfl/tracking`                               |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 31572 bytes                                          |  31572 |
| `https://www.kosedge.com/pro/nfl/tempo`                                  |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 23823 bytes                                          |  23823 |
| `https://www.kosedge.com/pro/nfl/standings`                              |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 76423 bytes                                          |  76423 |
| `https://www.kosedge.com/pro/nfl/stats`                                  |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 57283 bytes                                          |  57283 |
| `https://www.kosedge.com/pro/nfl/depth-charts`                           |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 26472 bytes                                          |  26472 |
| `https://www.kosedge.com/pro/nfl/rosters`                                |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 25777 bytes                                          |  25777 |
| `https://www.kosedge.com/pro/nfl/goalies`                                |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 23827 bytes                                          |  23827 |
| `https://www.kosedge.com/pro/nfl/props`                                  |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 26389 bytes                                          |  26389 |
| `https://www.kosedge.com/pro/cfb/slate/today`                            |    307 | `/pro/cfb/slate`       | HTTP 307 → /pro/cfb/slate                                                                |     48 |
| `https://www.kosedge.com/pro/cfb/execution`                              |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 28381 bytes                                          |  28381 |
| `https://www.kosedge.com/pro/cfb/tracking`                               |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 27562 bytes                                          |  27562 |
| `https://www.kosedge.com/pro/cfb/tempo`                                  |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 28665 bytes                                          |  28665 |
| `https://www.kosedge.com/pro/cfb/standings`                              |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 23831 bytes                                          |  23831 |
| `https://www.kosedge.com/pro/cfb/stats`                                  |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 23823 bytes                                          |  23823 |
| `https://www.kosedge.com/pro/cfb/injuries`                               |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 25985 bytes                                          |  25985 |
| `https://www.kosedge.com/pro/cfb/depth-charts`                           |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 23837 bytes                                          |  23837 |
| `https://www.kosedge.com/pro/cfb/rosters`                                |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 23827 bytes                                          |  23827 |
| `https://www.kosedge.com/pro/cfb/goalies`                                |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 23827 bytes                                          |  23827 |
| `https://www.kosedge.com/pro/cfb/props`                                  |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 23836 bytes                                          |  23836 |
| `https://www.kosedge.com/pro/ncaam/slate/today`                          |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 28183 bytes                                          |  28183 |
| `https://www.kosedge.com/pro/ncaam/execution`                            |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 28921 bytes                                          |  28921 |
| `https://www.kosedge.com/pro/ncaam/tracking`                             |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 27771 bytes                                          |  27771 |
| `https://www.kosedge.com/pro/ncaam/tempo`                                |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 29174 bytes                                          |  29174 |
| `https://www.kosedge.com/pro/ncaam/standings`                            |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 23837 bytes                                          |  23837 |
| `https://www.kosedge.com/pro/ncaam/stats`                                |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 23829 bytes                                          |  23829 |
| `https://www.kosedge.com/pro/ncaam/teams`                                |    200 | `—`                    | empty-copy match; h1=—                                                                   | 424172 |
| `https://www.kosedge.com/pro/ncaam/injuries`                             |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 23835 bytes                                          |  23835 |
| `https://www.kosedge.com/pro/ncaam/depth-charts`                         |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 23843 bytes                                          |  23843 |
| `https://www.kosedge.com/pro/ncaam/rosters`                              |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 23833 bytes                                          |  23833 |
| `https://www.kosedge.com/pro/ncaam/goalies`                              |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 23833 bytes                                          |  23833 |
| `https://www.kosedge.com/pro/ncaam/props`                                |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 23844 bytes                                          |  23844 |
| `https://www.kosedge.com/pro/nba/slate/today`                            |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 28105 bytes                                          |  28105 |
| `https://www.kosedge.com/pro/nba/execution`                              |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 28834 bytes                                          |  28834 |
| `https://www.kosedge.com/pro/nba/tracking`                               |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 27701 bytes                                          |  27701 |
| `https://www.kosedge.com/pro/nba/tempo`                                  |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 23823 bytes                                          |  23823 |
| `https://www.kosedge.com/pro/nba/standings`                              |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 23831 bytes                                          |  23831 |
| `https://www.kosedge.com/pro/nba/stats`                                  |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 23823 bytes                                          |  23823 |
| `https://www.kosedge.com/pro/nba/teams`                                  |    200 | `—`                    | empty-copy match; h1=—                                                                   |  60531 |
| `https://www.kosedge.com/pro/nba/injuries`                               |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 26799 bytes                                          |  26799 |
| `https://www.kosedge.com/pro/nba/depth-charts`                           |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 23837 bytes                                          |  23837 |
| `https://www.kosedge.com/pro/nba/rosters`                                |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 23827 bytes                                          |  23827 |
| `https://www.kosedge.com/pro/nba/goalies`                                |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 23827 bytes                                          |  23827 |
| `https://www.kosedge.com/pro/nba/props`                                  |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 28314 bytes                                          |  28314 |
| `https://www.kosedge.com/pro/mlb/slate/today`                            |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 28104 bytes                                          |  28104 |
| `https://www.kosedge.com/pro/mlb/execution`                              |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 28834 bytes                                          |  28834 |
| `https://www.kosedge.com/pro/mlb/tracking`                               |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 27701 bytes                                          |  27701 |
| `https://www.kosedge.com/pro/mlb/tempo`                                  |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 23823 bytes                                          |  23823 |
| `https://www.kosedge.com/pro/mlb/standings`                              |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 23831 bytes                                          |  23831 |
| `https://www.kosedge.com/pro/mlb/stats`                                  |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 23823 bytes                                          |  23823 |
| `https://www.kosedge.com/pro/mlb/teams`                                  |    200 | `—`                    | empty-copy match; h1=—                                                                   |  60430 |
| `https://www.kosedge.com/pro/mlb/injuries`                               |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 25951 bytes                                          |  25951 |
| `https://www.kosedge.com/pro/mlb/depth-charts`                           |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 23837 bytes                                          |  23837 |
| `https://www.kosedge.com/pro/mlb/rosters`                                |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 23827 bytes                                          |  23827 |
| `https://www.kosedge.com/pro/mlb/goalies`                                |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 23827 bytes                                          |  23827 |
| `https://www.kosedge.com/pro/mlb/props`                                  |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 28066 bytes                                          |  28066 |
| `https://www.kosedge.com/pro/nhl/slate/today`                            |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 28116 bytes                                          |  28116 |
| `https://www.kosedge.com/pro/nhl/execution`                              |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 28834 bytes                                          |  28834 |
| `https://www.kosedge.com/pro/nhl/tracking`                               |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 27701 bytes                                          |  27701 |
| `https://www.kosedge.com/pro/nhl/tempo`                                  |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 23823 bytes                                          |  23823 |
| `https://www.kosedge.com/pro/nhl/standings`                              |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 23831 bytes                                          |  23831 |
| `https://www.kosedge.com/pro/nhl/stats`                                  |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 23823 bytes                                          |  23823 |
| `https://www.kosedge.com/pro/nhl/teams`                                  |    200 | `—`                    | empty-copy match; h1=—                                                                   |  61997 |
| `https://www.kosedge.com/pro/nhl/injuries`                               |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 28639 bytes                                          |  28639 |
| `https://www.kosedge.com/pro/nhl/depth-charts`                           |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 23837 bytes                                          |  23837 |
| `https://www.kosedge.com/pro/nhl/rosters`                                |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 23827 bytes                                          |  23827 |
| `https://www.kosedge.com/pro/nhl/goalies`                                |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 29233 bytes                                          |  29233 |
| `https://www.kosedge.com/pro/nhl/props`                                  |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 28472 bytes                                          |  28472 |
| `https://www.kosedge.com/pro/wnba/slate/today`                           |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 28118 bytes                                          |  28118 |
| `https://www.kosedge.com/pro/wnba/execution`                             |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 28845 bytes                                          |  28845 |
| `https://www.kosedge.com/pro/wnba/tracking`                              |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 27710 bytes                                          |  27710 |
| `https://www.kosedge.com/pro/wnba/tempo`                                 |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 23826 bytes                                          |  23826 |
| `https://www.kosedge.com/pro/wnba/standings`                             |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 23834 bytes                                          |  23834 |
| `https://www.kosedge.com/pro/wnba/stats`                                 |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 23826 bytes                                          |  23826 |
| `https://www.kosedge.com/pro/wnba/teams`                                 |    200 | `—`                    | empty-copy match; h1=—                                                                   |  43753 |
| `https://www.kosedge.com/pro/wnba/injuries`                              |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 28588 bytes                                          |  28588 |
| `https://www.kosedge.com/pro/wnba/depth-charts`                          |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 23840 bytes                                          |  23840 |
| `https://www.kosedge.com/pro/wnba/rosters`                               |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 23830 bytes                                          |  23830 |
| `https://www.kosedge.com/pro/wnba/goalies`                               |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 23830 bytes                                          |  23830 |
| `https://www.kosedge.com/pro/wnba/props`                                 |    200 | `—`                    | HTML 200; title=Kos Edge Analytics; 28404 bytes                                          |  28404 |
| `https://www.kosedge.com/api/ping`                                       |    200 | `—`                    | HTML 200; title=—; 30 bytes                                                              |     30 |
| `https://www.kosedge.com/api/edge-board/nfl/assemble`                    |    503 | `—`                    | 503 nfl_edge_board_unavailable                                                           |    279 |
| `https://www.kosedge.com/api/edge-board/nfl/today`                       |    401 | `—`                    | 401 JSON Unauthorized (Unauthorized)                                                     |     75 |
| `https://www.kosedge.com/api/odds/nfl/compare`                           |    200 | `—`                    | JSON 200 empty rows (count=0)                                                            |    786 |
| `https://www.kosedge.com/api/edge-board/cfb/assemble`                    |    503 | `—`                    | 503 cfb_edge_board_unavailable                                                           |    282 |
| `https://www.kosedge.com/api/edge-board/cfb/today`                       |    401 | `—`                    | 401 JSON Unauthorized (Unauthorized)                                                     |     75 |
| `https://www.kosedge.com/api/odds/cfb/compare`                           |    200 | `—`                    | JSON 200 empty rows (count=0)                                                            |    786 |
| `https://www.kosedge.com/api/edge-board/ncaam/assemble`                  |    401 | `—`                    | 401 JSON Unauthorized (Unauthorized)                                                     |     24 |
| `https://www.kosedge.com/api/edge-board/ncaam/today`                     |    401 | `—`                    | 401 JSON Unauthorized (Unauthorized)                                                     |     75 |
| `https://www.kosedge.com/api/odds/ncaam/compare`                         |    200 | `—`                    | JSON 200 empty rows (count=0)                                                            |    774 |
| `https://www.kosedge.com/api/edge-board/nba/assemble`                    |    401 | `—`                    | 401 JSON Unauthorized (Unauthorized)                                                     |     24 |
| `https://www.kosedge.com/api/edge-board/nba/today`                       |    401 | `—`                    | 401 JSON Unauthorized (Unauthorized)                                                     |     75 |
| `https://www.kosedge.com/api/odds/nba/compare`                           |    200 | `—`                    | JSON 200 empty rows (count=0)                                                            |    774 |
| `https://www.kosedge.com/api/edge-board/mlb/assemble`                    |    401 | `—`                    | 401 JSON Unauthorized (Unauthorized)                                                     |     24 |
| `https://www.kosedge.com/api/edge-board/mlb/today`                       |    401 | `—`                    | 401 JSON Unauthorized (Unauthorized)                                                     |     75 |
| `https://www.kosedge.com/api/odds/mlb/compare`                           |    200 | `—`                    | JSON 200 empty rows (count=0)                                                            |    774 |
| `https://www.kosedge.com/api/edge-board/nhl/assemble`                    |    401 | `—`                    | 401 JSON Unauthorized (Unauthorized)                                                     |     24 |
| `https://www.kosedge.com/api/edge-board/nhl/today`                       |    401 | `—`                    | 401 JSON Unauthorized (Unauthorized)                                                     |     75 |
| `https://www.kosedge.com/api/odds/nhl/compare`                           |    200 | `—`                    | JSON 200 empty rows (count=0)                                                            |    774 |
| `https://www.kosedge.com/api/edge-board/wnba/assemble`                   |    401 | `—`                    | 401 JSON Unauthorized (Unauthorized)                                                     |     24 |
| `https://www.kosedge.com/api/edge-board/wnba/today`                      |    401 | `—`                    | 401 JSON Unauthorized (Unauthorized)                                                     |     75 |
| `https://www.kosedge.com/api/odds/wnba/compare`                          |    200 | `—`                    | JSON 200 empty rows (count=0)                                                            |    774 |
| `https://www.kosedge.com/api/nfl/fair-lines`                             |    401 | `—`                    | 401 JSON Unauthorized (Unauthorized)                                                     |     24 |
| `https://www.kosedge.com/api/nba/fair-lines`                             |    401 | `—`                    | 401 JSON Unauthorized (Unauthorized)                                                     |     24 |
| `https://www.kosedge.com/api/mlb/fair-lines`                             |    401 | `—`                    | 401 JSON Unauthorized (Unauthorized)                                                     |     24 |
| `https://www.kosedge.com/api/nhl/fair-lines`                             |    401 | `—`                    | 401 JSON Unauthorized (Unauthorized)                                                     |     24 |
| `https://www.kosedge.com/api/wnba/fair-lines`                            |    401 | `—`                    | 401 JSON Unauthorized (Unauthorized)                                                     |     24 |
| `https://www.kosedge.com/api/cfb/fair-lines`                             |    401 | `—`                    | 401 JSON Unauthorized (Unauthorized)                                                     |     24 |
| `https://www.kosedge.com/api/ncaaf/fair-lines`                           |    401 | `—`                    | 401 JSON Unauthorized (Unauthorized)                                                     |     24 |
| `https://www.kosedge.com/api/nfl/edges-desk`                             |    401 | `—`                    | 401 JSON Unauthorized (Unauthorized)                                                     |     24 |

---

## Appendix B — Code pointers (gating / sources)

| Concern                    | Path                                                                 |
| -------------------------- | -------------------------------------------------------------------- |
| Sport list                 | `apps/web/lib/sports.ts`                                             |
| Pro layout gate            | `apps/web/app/(pro)/pro/layout.tsx` + `lib/auth/pro.ts`              |
| Public Pro exceptions      | `apps/web/lib/pro-public-paths.ts`                                   |
| Football Coming Soon flags | `apps/web/lib/cfb-edge-board-public.ts`                              |
| Gate B assemble            | `apps/web/app/api/edge-board/[sport]/assemble/route.ts`              |
| Secret today               | `apps/web/app/api/edge-board/[sport]/today/route.ts`                 |
| Odds compare API           | `apps/web/app/api/odds/[sport]/compare/route.ts` + `lib/odds-api.ts` |
| Nav / KEI hrefs            | `apps/web/lib/sport-pro-nav.ts`                                      |
| Insights split             | `apps/web/lib/insights/content/index.ts`                             |
| Record sports              | `apps/web/app/record/[sport]/page.tsx` (`RECORD_SPORTS`)             |
| HTTP redirects             | `apps/web/next.config.ts` `redirects()`                              |
| Pathname for Pro layout    | `apps/web/proxy.ts` (`x-pathname`)                                   |

---

## Appendix C — Probe counts

| First status | Count (of 285) |
| -----------: | -------------: |
|          200 |            240 |
|          401 |             20 |
|          308 |             16 |
|          307 |              6 |
|          503 |              2 |
|          404 |              1 |

Coming Soon string present in first or followed document: **25** URLs (homepage + NFL/CFB boards + Pro football number pages + aliases).
