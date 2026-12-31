# CBB / NBA January desk — 31 December 2026

**Status:** DRAFT. Do not merge. Do not mark ready. Do not push to `deploy-vercel`.  
**Base:** `cursor/rc-integration-20261231` @ `122fa652`.  
**Principle:** The number is the product, not the pick. We will not sell access to a number we cannot defend.

NFL forecasts are not certified. This pass ships subscription value that works while the model service is offline: educational calculators, honest empty/unavailable odds, and a coherent CBB/NBA Pro desk that links **existing** cleared Insights and methodology. No new articles. No board flags flipped.

## Preflight classification

| Item                                                                                                                                                                                                     | Class                   | Notes                                                                                                  |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------- | ------------------------------------------------------------------------------------------------------ |
| `/insights` + doctrine (10 free essays)                                                                                                                                                                  | EXISTING AND VERIFIED   | Populated GET; hashes attested. Untouched.                                                             |
| Pro notes `nba-process-note-thin-slate` (`e3c33f3feacc2034520b535d9074064774c58bb3a78f93355ada43b7ba6fffec`), `cbb-market-vs-power` (`2f106775ed2d75eff9bfcf1867dab37a4fe0281f9caf2a1ede6295c5189c9b52`) | EXISTING AND VERIFIED   | Fail-closed Pro body source (`none`) even for entitled sessions. Hashes preserved. Linked, not edited. |
| `/methodology`, `/limitations`, `/pro/model-transparency`                                                                                                                                                | EXISTING AND VERIFIED   | Transparency claims already gated. Linked, not rewritten.                                              |
| Pro layout `getProAccessState` / Insights `getEntitledProAccessState`                                                                                                                                    | EXISTING AND VERIFIED   | Server-side. Calculator routes reuse Pro layout.                                                       |
| `lib/american-odds.ts` + `lib/line-curve/american.ts`                                                                                                                                                    | EXISTING AND VERIFIED   | Implied prob, vig/hold. Calculator reuses these.                                                       |
| `/pro/nba/overview`, `/pro/ncaam/overview`                                                                                                                                                               | EXISTING BUT UNVERIFIED | Shells existed; sold Edge Board as the live path. Rewired to Insights + calculator.                    |
| `/edge-board/ncaam`, `/edge-board/nba`                                                                                                                                                                   | EXISTING BUT UNVERIFIED | Public HTML shells. Assemble 401 / loading. **Not turned on.**                                         |
| `/odds/{nba,ncaam}` + compare API                                                                                                                                                                        | EXISTING BUT UNVERIFIED | 200 with `rows: []`, `asOf: null`, books `carried`. Honesty pass: empty ≠ live.                        |
| `/pro/nba/fair-lines` degraded banner                                                                                                                                                                    | EXISTING AND VERIFIED   | Degraded-mode tests. Untouched model fetch.                                                            |
| Interactive spread/total/ML calculator                                                                                                                                                                   | MISSING → added         | User-entered, educational, Pro-gated.                                                                  |
| Carried-without-quotes treated as live                                                                                                                                                                   | SUPERSEDED              | Compare Odds no longer lists designated books as a live strip when rows are empty.                     |
| NBA desk “Edge Board → Fantasy → Props dark” as the January SKU                                                                                                                                          | SUPERSEDED              | January path is Insights → calculator → methodology.                                                   |
| NFL / CFB Edge Board flags                                                                                                                                                                               | EXISTING AND VERIFIED   | Stay `false`. Coming Soon ON.                                                                          |

## What this PR does not do

- No new published articles; Insights hashes/attestations unchanged.
- No dark CBB/NBA/other board enablement. Assemble stays gated.
- No NFL model code, no Stripe/account journey, no prices, no Railway, no real DB migrations, no secrets.
- No performance, ROI, or “beats the market” claims.

## Owner decisions (for Chief)

1. **January SKU without NFL CLEAR:** Insights + educational calculator + honest empty boards (this PR). Not a paid live CBB/NBA Edge Board.
2. **CBB/NBA public shells:** remain public HTML; numbers stay unavailable until a live as-of exists. Do not flip football Coming Soon onto CBB.
3. **Pro calculator:** behind `getProAccessState` (anonymous → sign-in, free → pricing).
4. **Insights Pro bodies:** remain fail-closed on source `none` even for entitled sessions until that bind is a separate CLEAR.
