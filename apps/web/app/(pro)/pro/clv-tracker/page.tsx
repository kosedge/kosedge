import Link from "next/link";
import FootballSubscriberForecastUnavailable from "@/components/FootballSubscriberForecastUnavailable";
import NflProShell from "@/components/pro/nfl/NflProShell";
import { evaluateNflSubscriberForecastReleaseForRequest } from "@/lib/football-internal-qa";

export const dynamic = "force-dynamic";

export default async function CLVTrackerPage() {
  if (!(await evaluateNflSubscriberForecastReleaseForRequest()).allowed) {
    return (
      <FootballSubscriberForecastUnavailable sport="nfl" title="CLV Tracker" />
    );
  }

  return (
    <NflProShell
      pageTitle="CLV Tracker"
      pageSubtitle="Closing Line Value — did the market move toward our number after we made the play? Research accountability, not a picks feed."
      actions={
        <Link
          href="/pro/model-transparency"
          className="rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-sm hover:border-kos-gold/35"
        >
          Model Transparency
        </Link>
      }
    >
      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-10">
        <p className="text-sm text-kos-text/80">
          CLV Tracker is not currently available.
        </p>
      </main>
    </NflProShell>
  );
}
