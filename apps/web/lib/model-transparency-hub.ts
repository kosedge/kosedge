/**
 * Copy for /pro/model-transparency — the one product-surface explanation hub.
 * Keep boards clean; this file is the SoT for Model / KEI / Edge language.
 * Every customer-facing sentence carries a repo citation for Riley Nash.
 */

export const MODEL_TRANSPARENCY_HREF = "/pro/model-transparency";
export const MODEL_TRANSPARENCY_TITLE = "Model Transparency";
export const MODEL_TRANSPARENCY_ONE_LINER =
  "How KosEdge model, handicap, and product surfaces work — in one place";

export type CitedTransparencyLine = {
  text: string;
  cite: string;
};

export const MODEL_TRANSPARENCY_CONTRACT = [
  {
    term: "Model",
    meaning:
      "Research fair — a pure sim / strength snapshot. It does not drive PLAY or LEAN on its own.",
    cite: "apps/web/lib/kei-lines.ts; services/model-service/src/services/nfl_model_handicap.py; apps/web/lib/nfl-decision-engine.ts",
  },
  {
    term: "KEI",
    meaning:
      "Final handicap. Model plus late information and reprice — desk factors such as injury, rest, weather, confirmation.",
    cite: "services/model-service/src/services/nfl_kei_week1_reprice.py; services/model-service/src/services/nfl_model_handicap.py",
  },
  {
    term: "Edge / Tag",
    meaning:
      "KEI versus the best available market only — never pure Model versus market for PLAY or LEAN.",
    cite: "apps/web/lib/nfl-decision-engine.ts; apps/web/lib/nfl-tag-policy.ts",
  },
  {
    term: "Estimates",
    meaning:
      "Numbers are research estimates, not instructions to bet and not a profitability promise.",
    cite: "apps/web/app/disclaimer/page.tsx",
  },
] as const;

export const MODEL_TRANSPARENCY_SHOW: readonly CitedTransparencyLine[] = [
  {
    text: "Honest empty, preseason, markets-only, and engine-warming states — no fake rows to fill a board.",
    cite: "apps/web/lib/model-service-status.ts; apps/web/lib/edge-board-kei-availability.ts; apps/web/lib/nfl-season-engine-format.ts",
  },
  {
    text: "Thin sample and low-depth runs labeled as such.",
    cite: 'apps/web/lib/nfl-season-engine-format.ts; services/model-service/src/services/nfl_season_engine/efficiency_backbone.py ("Thin samples are labeled")',
  },
  {
    text: "Fantasy: Model rank is projection order, not recommended pick order. ADP-aware advice lives on Builder and Mock.",
    cite: "apps/web/components/pro/nfl/fantasy/FantasyDraftDeskClient.tsx; apps/web/lib/fantasy/mock-cpu.ts",
  },
];

export const MODEL_TRANSPARENCY_DONT: readonly CitedTransparencyLine[] = [
  {
    text: "We do not invent KEI, copy books into KEI cells, or imply CLV from a short live sample.",
    cite: "apps/web/components/EdgeBoard.tsx; apps/web/lib/build-edge-board-rows.ts; apps/web/lib/nfl-clv-semantics.ts",
  },
  {
    text: "We do not sell locks, pick-service instructions, or a sure thing.",
    cite: "apps/web/app/disclaimer/page.tsx; apps/web/app/about/page.tsx",
  },
];

export type ModelTransparencyGlossaryEntry = {
  id: string;
  title: string;
  href?: string;
  lines: readonly CitedTransparencyLine[];
};

export const MODEL_TRANSPARENCY_GLOSSARY: readonly ModelTransparencyGlossaryEntry[] =
  [
    {
      id: "desk-status",
      title: "Desk status (PRESEASON / data stale)",
      lines: [
        {
          text: "PRESEASON / production no-go: PLAY stake tags stay research-only until readiness is go.",
          cite: "apps/web/lib/nfl-production-readiness.ts; apps/web/lib/nfl-publish-policy.ts",
        },
        {
          text: "data stale: boards may use the last owned snapshot; do not treat PLAY tags as live stakes until freshness recovers.",
          cite: "docs/NFL_DATA_RESILIENCE.md; services/model-service/data_platform_nfl/freshness.py",
        },
        {
          text: "Freshness and readiness probes still gate PLAY tags. Policy lives here — not on product boards.",
          cite: "apps/web/lib/nfl-production-readiness.ts; services/model-service/data_platform_nfl/freshness.py; apps/web/components/pro/SportProShell.tsx",
        },
        {
          text: "Historical performance reporting is pending independent validation. No result is independently certified.",
          cite: "apps/web/lib/cfb-edge-board-public.ts; docs/security/CONTROLLED_RESTORATION_CHECKLIST.md; apps/web/lib/verified-performance-records.json",
        },
      ],
    },
    {
      id: "edge-board",
      title: "Edge Board",
      href: "/edge-board/nfl",
      lines: [
        {
          text: "The action board: KEI versus the best market on the slate.",
          cite: "apps/web/lib/nfl-decision-engine.ts; apps/web/lib/nfl-tag-policy.ts",
        },
        {
          text: "Tags (PASS / LEAN / PLAY) compare KEI to current books — never Model to market.",
          cite: "apps/web/lib/nfl-decision-engine.ts; apps/web/lib/nfl-tag-policy.ts",
        },
        {
          text: "Empty, markets-only, and warming states stay honest. Not a pick ticker.",
          cite: "apps/web/lib/model-service-status.ts; apps/web/lib/edge-board-kei-availability.ts; apps/web/lib/nfl-season-engine-format.ts",
        },
      ],
    },
    {
      id: "kei-lines",
      title: "KEI Lines",
      href: "/pro/nfl/fair-lines",
      lines: [
        {
          text: "Published handicap after Model plus late information.",
          cite: "apps/web/lib/nfl-fair-lines.ts; services/model-service/src/services/nfl_model_handicap.py",
        },
        {
          text: "The Model column is research fair and can differ from KEI.",
          cite: "apps/web/lib/nfl-fair-lines.ts; services/model-service/src/services/nfl_model_handicap.py",
        },
        {
          text: "Edges and tags still use KEI versus market only.",
          cite: "apps/web/lib/nfl-fair-lines.ts; services/model-service/src/services/nfl_model_handicap.py",
        },
      ],
    },
    {
      id: "weekly-slate",
      title: "Weekly slate / matchups",
      href: "/pro/nfl/slate/today",
      lines: [
        {
          text: "The week's games, matchup briefs, and slate snapshot.",
          cite: "apps/web/lib/nfl-slate.ts; apps/web/app/(pro)/pro/nfl/slate/[date]/page.tsx",
        },
        {
          text: "Not a second pricing engine — lines and tags still come from KEI versus market.",
          cite: "apps/web/lib/model-transparency-hub.ts; apps/web/lib/nfl-decision-engine.ts",
        },
      ],
    },
    {
      id: "survivor",
      title: "Survivor",
      href: "/pro/nfl/survivor",
      lines: [
        {
          text: "Season-path planner: remaining teams, byes, and suggested paths.",
          cite: "services/model-service/src/services/nfl_season_engine/__init__.py; apps/web/app/(pro)/pro/nfl/survivor/page.tsx",
        },
        {
          text: "This week % on the desk is KEI SU win probability (same as Pick’em) when a fair line joins.",
          cite: "apps/web/lib/nfl-survivor-kei.ts",
        },
        {
          text: "Path / save / pick-now still use the season engine. Interactive runs are low-depth estimates.",
          cite: "apps/web/lib/nfl-survivor-kei.ts; apps/web/components/pro/nfl/SeasonEngineSurvivorPlannerClient.tsx",
        },
        {
          text: "Packaged depth as-of is not a live injury feed. Path % is research, not a promise.",
          cite: "apps/web/lib/model-transparency-hub.ts; apps/web/lib/nfl-surface-honesty.ts",
        },
      ],
    },
    {
      id: "fantasy",
      title: "Fantasy",
      href: "/pro/nfl/dfs",
      lines: [
        {
          text: "In-season landing is this week’s DFS slate. Mock rooms are parked.",
          cite: "docs/ops/NFL_INSEASON_WEEKLY_OS_v1.md",
        },
        {
          text: "Draft board (hidden) still uses Value Δ + Wait/Take. Model rank is projection order, not pick order.",
          cite: "docs/ops/NFL_INSEASON_WEEKLY_OS_v1.md; apps/web/lib/fantasy/load-desk.ts; apps/web/lib/fantasy/value-aware-recs.ts",
        },
        {
          text: "ADP source and freshness stay on the board. Missing K/DST stay empty until they exist.",
          cite: "apps/web/lib/fantasy/adp-fantasypros.ts; apps/web/lib/fantasy/load-desk.ts",
        },
      ],
    },
    {
      id: "pickem",
      title: "Pick’em",
      href: "/pro/nfl/fantasy/pickem",
      lines: [
        {
          text: "Two cards: ATS (default) and Straight up. Rank is 1–N, not a stake.",
          cite: "apps/web/lib/nfl-pickem.ts; apps/web/app/(pro)/pro/nfl/fantasy/pickem/page.tsx",
        },
        {
          text: "ATS side is KEI vs the stake line (DK → FD → consensus). SU side is the KEI winner.",
          cite: "apps/web/lib/nfl-pickem.ts",
        },
        {
          text: "PLAY / LEAN only change sort order. Research estimates, not instructions to bet.",
          cite: "apps/web/lib/nfl-pickem.ts; apps/web/app/disclaimer/page.tsx",
        },
      ],
    },
    {
      id: "game-boxes",
      title: "Game Boxes / Season Model",
      href: "/pro/nfl/model",
      lines: [
        {
          text: "One production spine: player-game means for boxes; season totals are the sum of weeks.",
          cite: "services/model-service/src/services/nfl_player_production.py; services/model-service/src/services/nfl_game_boxes_spine.py; apps/web/lib/nfl-weekly-props-live.ts",
        },
        {
          text: "True PR, Game Boxes, and Survivor share that engine — not three stories.",
          cite: "services/model-service/src/services/nfl_season_engine/__init__.py; apps/web/app/(pro)/pro/nfl/model/page.tsx",
        },
        {
          text: "Preseason boards are labeled as such.",
          cite: "apps/web/lib/nfl-truth-label.ts; apps/web/components/pro/HonestStatusBanner.tsx",
        },
      ],
    },
    {
      id: "power-ratings",
      title: "Power Ratings",
      href: "/pro/power-ratings/nfl",
      lines: [
        {
          text: "Strength snapshot that feeds the model — not a bet card.",
          cite: "apps/web/lib/power-ratings.ts; apps/web/app/(pro)/pro/power-ratings/[sport]/page.tsx",
        },
        {
          text: "Rank order reflects team strength — research, not a bet card.",
          cite: "apps/web/app/(pro)/pro/power-ratings/[sport]/page.tsx",
        },
        {
          text: "Current pin is Method B compressed strength.",
          cite: "apps/web/lib/power-ratings.ts",
        },
      ],
    },
    {
      id: "camp-desk",
      title: "Club Desk / Injuries & News",
      href: "/pro/nfl/club",
      lines: [
        {
          text: "Club Desk: dated KosEdge notes with citations, not an X timeline.",
          cite: "apps/web/lib/nfl-camp-desk.ts; apps/web/lib/nfl-espn-news.ts",
        },
        {
          text: "Injuries & News: the feed when it is posted.",
          cite: "apps/web/lib/nfl-camp-desk.ts; apps/web/lib/nfl-espn-news.ts",
        },
        {
          text: "Neither is a pricing engine.",
          cite: "apps/web/lib/nfl-camp-desk.ts; apps/web/lib/nfl-espn-news.ts",
        },
      ],
    },
    {
      id: "insights",
      title: "Insights / Doctrine",
      href: "/insights/doctrine",
      lines: [
        {
          text: "Evergreen process writing — how the desk thinks, not live numbers.",
          cite: "apps/web/lib/insights/content/doctrine.ts; apps/web/app/methodology/page.tsx; apps/web/app/limitations/page.tsx",
        },
        {
          text: "Methodology, Limitations, and About stay the public long-form. This hub is the product map.",
          cite: "apps/web/lib/insights/content/doctrine.ts; apps/web/app/methodology/page.tsx; apps/web/app/limitations/page.tsx",
        },
      ],
    },
    {
      id: "props",
      title: "Props",
      href: "/pro/nfl/props",
      lines: [
        {
          text: "Weekly player means from the same production spine as fantasy.",
          cite: "services/model-service/src/services/nfl_player_production.py; apps/web/lib/nfl-weekly-props-live.ts",
        },
        {
          text: "Edge versus market when a book is joined. No PLAY / LEAN stake tags.",
          cite: "apps/web/lib/nfl-weekly-props-live.ts; apps/web/lib/nfl-dead-tiers.ts",
        },
        {
          text: "2026 preseason receiving grain is labeled. Not a profitability claim.",
          cite: "apps/web/lib/nfl-weekly-props-live.ts",
        },
      ],
    },
  ];

export const MODEL_TRANSPARENCY_FOOTER_LINKS = [
  { href: "/methodology", label: "Methodology" },
  { href: "/limitations", label: "Limitations" },
  { href: "/about", label: "About" },
  { href: "/disclaimer", label: "Disclaimer" },
] as const;

const FORBIDDEN_HUB_PHRASES = [
  /guaranteed edge/i,
  /lock of the (day|week)/i,
  /must bet/i,
  /can't lose/i,
] as const;

export function modelTransparencyHubCopy(): string {
  return [
    MODEL_TRANSPARENCY_TITLE,
    MODEL_TRANSPARENCY_ONE_LINER,
    ...MODEL_TRANSPARENCY_CONTRACT.map((row) => `${row.term} ${row.meaning}`),
    ...MODEL_TRANSPARENCY_SHOW.map((line) => line.text),
    ...MODEL_TRANSPARENCY_DONT.map((line) => line.text),
    ...MODEL_TRANSPARENCY_GLOSSARY.flatMap((entry) => [
      entry.title,
      ...entry.lines.map((line) => line.text),
    ]),
  ].join("\n");
}

export function assertModelTransparencyHubSafe(
  copy = modelTransparencyHubCopy(),
) {
  for (const pattern of FORBIDDEN_HUB_PHRASES) {
    if (pattern.test(copy)) {
      throw new Error(`Hub copy contains forbidden phrase: ${pattern}`);
    }
  }
}
