# P2 Model transparency — acceptance 2026-12-31

**PR scope:** public `/methodology`, `/limitations`, `/pro/model-transparency`.  
**Launch requirement:** subscribers can understand how the models work and where they fall short, before they pay.

| ID  | Criterion                                                                                     | Evidence                                                                                           | Result                                            |
| --- | --------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| A1  | Public `/methodology` explains KEI and fair lines                                             | `apps/web/app/methodology/page.tsx` claims C-KEI-1…C-KEI-9                                         | PASS                                              |
| A2  | Public `/methodology` explains what confidence means and how it is shown                      | claims C-CONF-1…C-CONF-4, C-CONF-6, C-CONF-7 (C-CONF-5 deleted)                                    | PASS                                              |
| A3  | Data sources named                                                                            | The Odds API, nflverse, Open-Meteo / NWS, ESPN / RotoWire RSS, FantasyPros                         | PASS                                              |
| A4  | Update cadence documented                                                                     | Injury → KEI windows Thu 16:00 ET, Fri 16:00 ET, gameday ~90 min, post-game no KEI                 | PASS                                              |
| A5  | Known limitations on `/limitations`                                                           | NFL not independently validated / edges off; PLAY locks; publish identity; data gaps               | PASS                                              |
| A6  | Historical performance section says reporting is pending independent validation               | C-PERF-1 on methodology, limitations, and hub                                                      | PASS                                              |
| A7  | No historical performance, record, ROI, win rate, CLV figure, or backtest number is published | empty `verified-performance-records.json`; historical benchmark stripped from hub; copy scan tests | PASS                                              |
| A8  | Performance component renders **nothing** when the config is empty                            | `VerifiedPerformanceRecords` + `verified-performance-records.test.ts`                              | PASS                                              |
| A9  | Component renders only schema-valid approved records                                          | `selectApprovedRecords` / Zod schema; unapproved rows dropped                                      | PASS                                              |
| A10 | Shipped config is empty, with schema and tests                                                | `schemaVersion: 1`, `records: []`                                                                  | PASS                                              |
| A11 | Every factual sentence is on the Riley claim list with a repo cite                            | `docs/product/MODEL_TRANSPARENCY_CLAIMS_20261231.md` + coverage test                               | PASS                                              |
| A12 | Confidence copy is mechanism only, never accuracy                                             | C-CONF-4; forbidden `% accurate` scan                                                              | PASS                                              |
| A13 | `NFL_EDGE_BOARD_PUBLIC_ENABLED` and `CFB_EDGE_BOARD_PUBLIC_ENABLED` stay false                | untouched constants in `cfb-edge-board-public.ts`                                                  | PASS                                              |
| A14 | Draft PR only; no merge, no deploy-vercel push, no Railway                                    | process lock                                                                                       | PASS (process)                                    |
| A15 | CI: PR Quality Checks and Production Gate green                                               | GitHub Actions on this draft PR                                                                    | PASS (prior head); re-check after CoS copy update |
| A16 | Public copy uses CoS NFL wording; no 0/8; no held-out or sealed-season reference              | C-STATUS-1; C-LIM-7 deleted                                                                        | PASS                                              |
| A17 | independentValidationId stamp rule documented on the schema                                   | Model Validation Lead after a ruling; owner sign-off to publish                                    | PASS                                              |

## Out of scope (sibling drafts)

- Pricing / legal pages (PR #721)
- Billing (PR #722)
- SEO metadata / sitemap (PR #724)
- Account auth
- C10 secret-header / Gate B closure docs
- production-smoke and CFB soak CI
- Restricted internal `data/` seasons
