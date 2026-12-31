# Public web quality audit — 2026-12-31

Performance, accessibility (WCAG 2.1 AA), and SEO pass on `apps/web` public, unauthenticated surfaces. No redesign. NFL/CFB public house numbers stay Coming Soon (`NFL_EDGE_BOARD_PUBLIC_ENABLED` and `CFB_EDGE_BOARD_PUBLIC_ENABLED` remain `false`). `/pro` is not indexed.

**Branch:** `cursor/web-quality-audit-b339` (draft PR). Base: `deploy-vercel` @ `b0dcedfd`.

## Scope audited

| Surface                          | Notes                                                                                                                        |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Home `/`                         | Marketing hero + Coming Soon board column (CFB public numbers off)                                                           |
| Edge Board `/edge-board/{sport}` | Coming Soon for NFL/CFB; other sports still assemble client-side                                                             |
| CFB pages that render today      | `/edge-board/cfb` Coming Soon, `/insights/sports/cfb`, `/insights/notes/cfb-survivor-trap-spots`, `/record/cfb`, `/odds/cfb` |
| Marketing                        | About, Methodology, Insights hubs, Contact                                                                                   |
| Legal (already existed)          | Privacy, Terms, Disclaimer — sitemap + metadata only                                                                         |
| Pricing (already existed)        | Sitemap + metadata only; copy owned by another agent                                                                         |
| 404                              | `not-found.tsx`                                                                                                              |

Out of scope: `/pro/*` (noindex), APIs, auth, Railway, sealed `data/`, pricing/legal copy.

## Before (code + first Lighthouse pass)

Measured against `deploy-vercel` @ `b0dcedfd`, then a first local Lighthouse run on the unfixed homepage.

### SEO

- **No `robots.txt` and no `sitemap.xml`.** Crawlers had no allow/disallow map and no URL inventory.
- Root metadata was title + description + favicon only. **No Open Graph, Twitter cards, canonical, robots, apple-touch-icon, or `theme-color`.**
- Home, Edge Board, Odds, 404, and Pricing did not export route-level metadata. Share cards would fall back to the generic root title.
- **No JSON-LD** (Organization / WebSite).
- **No web app manifest.**
- `/pro` HTML could still be indexed if a crawler found a URL — nothing sent `X-Robots-Tag` or `noindex`.
- 404 did not declare `noindex`.

### Accessibility

- No skip-to-content link.
- Marketing pages wrapped `<header>` and `<footer>` inside `<main>` (landmark noise).
- Site header logo link had no guaranteed accessible name pattern; later Lighthouse flagged **Label-in-Name** (`aria-label="Kos Edge Analytics home"` vs visible “KosEdge Analytics”).
- Gold CTAs failed contrast **1.6:1**. Root cause: unlayered `a { color: inherit }` in `globals.css` beat Tailwind `text-black`, so gold buttons painted `gray-100` on gold.
- `font-bebas` was used on the hero but **Bebas Neue was never loaded** (`font-bebas` was not a real face).
- `animate-pulse-slow` was referenced but **never defined**; no global `prefers-reduced-motion` beyond fantasy-desk cards.
- Sport pills / Coming Soon selectors were not `nav` landmarks; Insights tabs lacked `aria-current`.
- Small muted copy used `text-white/45` and `text-kos-text/50` (under 4.5:1 on `#070a0f`).

### Performance / Core Web Vitals risk

- Homepage **statically imported** the full client `EdgeBoard` (~1.1k lines, decision engine, NHL/MLB display, mobile cards) to render Coming Soon.
- Edge Board / Odds sport pages **statically imported** heavy client boards even on Coming Soon / SSR shells.
- Display font not in `next/font` (FOIT/FOUT + faux-bold risk).
- Logo `next/image` missing `sizes`.
- Decorative pulse blobs had no reduced-motion cutoff.

### First Lighthouse (homepage, desktop, pre-contrast/name fixes)

Local `next start` on 127.0.0.1:3010, Lighthouse 12.6, desktop preset.

| Category       | Score |
| -------------- | ----- |
| Performance    | 99    |
| Accessibility  | 95    |
| Best Practices | 96    |
| SEO            | 100   |

Accessibility 95 was **color-contrast** on gold CTAs + **label-content-name-mismatch** on the logo link. Best Practices 96 is local `GET /api/auth/session` 500 (no Auth.js secret in this sandbox) — not a production www issue.

## After

### SEO

- `app/robots.ts` — `Allow: /`; `Disallow: /pro/`, `/api/`, `/auth/`, `/dev/`; sitemap + host `https://www.kosedge.com`.
- `app/sitemap.ts` — 50 public URLs (home, marketing, legal, pricing, insights + doctrine/notes/sports, edge-board and odds per sport, CFB/NFL record, wall chart). **Zero `/pro`, `/api`, `/auth`, `/dev`.**
- `app/manifest.ts` — name, theme `#070a0f`, icons.
- Root metadata: OG + Twitter (`summary`), apple-touch-icon, theme-color, robots index/follow. Per-route `publicPageMetadata()` adds canonical + OG on public pages.
- `/pro`, `/auth`, `/dev` layouts export `noindex, nofollow`. `next.config` sends **`X-Robots-Tag: noindex, nofollow`** on those prefixes (and `/api`).
- 404 is `noindex, nofollow, nocache`.
- Organization + WebSite JSON-LD on every page via root layout.

Live local checks:

```
GET /robots.txt  200  Allow: / ; Disallow /pro/ /api/ /auth/ /dev/
GET /sitemap.xml 200  50 urls, none under /pro /api /auth
GET /            title + canonical + og:* + twitter:* + ld+json + skip link
GET /edge-board/cfb  title "College Football Edge Board — Coming soon"
GET /this-page-does-not-exist  404 + noindex
GET /pro         X-Robots-Tag: noindex, nofollow
```

### Accessibility

- Skip link → `#main-content`; marketing pages use `MarketingShell` (header / main / footer).
- Logo: decorative `alt=""`, accessible name is the visible wordmark (Label-in-Name pass).
- Gold CTAs: `a { color: inherit }` moved into `@layer base` so `text-black` wins. Contrast items: **0**.
- Bebas Neue via `next/font/google` (`--font-display`), `.font-bebas` mapped, `display: swap`, woff2 preload in the document.
- `:focus-visible` gold ring kept; skip link is visible on focus.
- Global `prefers-reduced-motion` + defined `animate-pulse-slow`.
- Sport selectors and Insights tabs: `nav` + `aria-current`.
- Muted legal/meta copy lifted to ~`white/70` on public pages.

### Performance

- Homepage Coming Soon is a **server** `CfbEdgeBoardUnavailable` card. The Edge Board client chunk is a `next/dynamic` import **only if** CFB public numbers are re-enabled.
- `/edge-board/[sport]` dynamically imports `EdgeBoardSportClient`; Coming Soon does not mount it and does not bootstrap assemble.
- `/odds/[sport]` dynamically imports `OddsCompareBoard`.
- Logo `sizes` set. Images: AVIF + WebP.

## Lighthouse (after, local production `next start`)

Chrome headless, Lighthouse 12.6. Desktop preset unless noted. **Auth session 500 in this sandbox** holds Best Practices at 96 on every page.

| Page                               | Perf | A11y |  BP | SEO |
| ---------------------------------- | ---: | ---: | --: | --: |
| `/` desktop                        |  100 |  100 |  96 | 100 |
| `/about` desktop                   |  100 |  100 |  96 | 100 |
| `/edge-board/cfb` desktop          |  100 |  100 |  96 | 100 |
| `/insights` desktop                |  100 |  100 |  96 | 100 |
| `/` mobile (Lighthouse default 4G) |   88 |  100 |  96 | 100 |

### Core Web Vitals (lab)

| Page                   | FCP  | LCP  | TBT   | CLS   | SI   |
| ---------------------- | ---- | ---- | ----- | ----- | ---- |
| Home desktop           | 0.3s | 0.8s | 0ms   | 0     | 0.5s |
| CFB Edge Board desktop | 0.3s | 0.7s | 0ms   | 0.004 | 0.5s |
| About desktop          | 0.3s | 0.6s | 0ms   | 0     | 0.3s |
| Home mobile            | 1.1s | 3.0s | 150ms | 0.127 | 1.1s |

Mobile LCP is the hero body copy (render delay under 4G throttle + SessionProvider hydrate). Mobile CLS is consistent with `display: swap` on Inter/Bebas — not an unsized image.

These are **lab** numbers on localhost, not CrUX. Production www will differ (TTFB, CDN, GA4).

## Tests

`apps/web/__tests__/lib/seo.test.ts`

- Football public flags stay false
- robots allow/disallow contract
- sitemap includes public paths (incl. CFB insights + `/pricing` + legal) and excludes `/pro` `/api` `/auth` `/dev`
- metadata helper (canonical, OG, Twitter)
- JSON-LD graph
- homepage does **not** statically import `EdgeBoard`
- Coming Soon board still fail-closes
- skip link / fonts / OG in root layout
- `@layer base` link color (gold CTA contrast)

Ran locally:

```
vitest: seo + football-public-numbers + insights/content + pro-public-paths  →  22 passed, then seo 10 passed
eslint: changed web TS files  →  clean
typecheck: @kosedge/web  →  pass
next build: pass (robots.txt + sitemap.xml emitted)
```

## Owner decisions (exact choices)

1. **Open Graph image:** keep using `/brand/kosedge-logo.png` (current) **or** commission a 1200×630 `og-default.png` and point `DEFAULT_OG_IMAGE` at it. Logo cards are square-ish; large-card social previews will crop.
2. **Twitter card type:** stay `summary` until a 1200×630 asset exists **or** switch to `summary_large_image` now and accept crop.
3. **`twitter:site` handle:** omit (current) **or** set `@…` if Kos Edge has a public X account to attach.
4. **Compare Odds default:** `/odds` still redirects to `/odds/nfl` while NFL house numbers are Coming Soon. Keep that redirect **or** retarget to `/odds/ncaam` (or another live sport).
5. **NFL wall chart `/wall-chart/nfl-2026`:** indexed in the sitemap (printable marketing) **or** `noindex` until NFL numbers CLEAR.
6. **`/pro` noindex is total:** includes currently “public” Pro docs (`/pro/nfl/launch-notes`, `/pro/model-transparency`). Keep blanket noindex (this PR, per spec) **or** allowlist those two paths in robots + sitemap.
7. **SessionProvider on public marketing:** homepage still client-fetches `/api/auth/session`. Keep for Pro CTA state **or** split a server-only marketing layout to drop that request (helps mobile TBT/LCP and the local Best Practices 500).
8. **Display font CLS:** keep Bebas Neue `display: swap` (current, brand) **or** `display: optional` to cut mobile CLS at the cost of the hero sometimes rendering Inter.

## Non-goals / leftover

- Pricing and legal _copy_ — another agent.
- C10 secret-header / Railway — another agent; Railway stayed offline.
- No production deploy. Draft PR only.
- CrUX / Search Console field data not available in this environment.
