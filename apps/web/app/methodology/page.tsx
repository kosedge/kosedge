import Link from "next/link";
import SiteHeader from "@/components/layout/SiteHeader";
import SiteFooter from "@/components/layout/SiteFooter";
import { FunnelPageView } from "@/lib/analytics/FunnelPageView";
import VerifiedPerformanceRecords from "@/components/VerifiedPerformanceRecords";
import {
  TransparencyClaimBlocks,
  TransparencyClaimList,
} from "@/components/TransparencyClaimBlocks";
import {
  LIMITATIONS_HREF,
  PERFORMANCE_PENDING_HEADING,
  getTransparencyClaim,
} from "@/lib/model-transparency-public";
import { MODEL_TRANSPARENCY_HREF } from "@/lib/model-transparency-hub";
import { publicPageMetadata } from "@/lib/seo";

export const metadata = publicPageMetadata({
  title: "Methodology",
  description:
    "How KosEdge Model, KEI, and fair lines are built; what confidence means; named data sources; update cadence; and known limitations.",
  path: "/methodology",
});

export default function MethodologyPage() {
  return (
    <main className="min-h-screen bg-kos-black text-kos-text">
      <FunnelPageView event="free_value_view" surface="methodology" />
      <SiteHeader />
      <article className="mx-auto max-w-3xl px-5 pt-10 pb-20 sm:px-6">
        <h1 className="text-4xl font-extrabold tracking-tight">Methodology</h1>
        <p className="mt-3 text-xl font-semibold text-kos-gold">
          Process over noise
        </p>
        <p className="mt-3 text-base font-medium text-kos-gold">
          Built on Data. Driven by Edge.
        </p>
        <p className="mt-4 text-base leading-7 text-white/80">
          This page is the public explanation of how KosEdge numbers are built
          and where they stop. Read it before you pay.
        </p>

        <div className="mt-8 flex flex-wrap gap-3">
          <Link
            href={LIMITATIONS_HREF}
            className="inline-flex rounded-xl bg-kos-gold px-5 py-3 text-sm font-semibold text-black hover:opacity-90"
          >
            Limitations
          </Link>
          <Link
            href={MODEL_TRANSPARENCY_HREF}
            className="inline-flex rounded-xl border border-kos-border bg-kos-surface/40 px-5 py-3 text-sm font-semibold text-kos-text hover:border-kos-gold/40"
          >
            Model Transparency
          </Link>
          <Link
            href="/insights/doctrine"
            className="inline-flex rounded-xl border border-kos-border bg-kos-surface/40 px-5 py-3 text-sm font-semibold text-kos-text hover:border-kos-gold/40"
          >
            Insights Doctrine
          </Link>
          <Link
            href="/disclaimer"
            className="inline-flex rounded-xl border border-kos-border bg-kos-surface/40 px-5 py-3 text-sm font-semibold text-kos-text hover:border-kos-gold/40"
          >
            Disclaimer
          </Link>
        </div>

        <hr className="my-10 border-white/15" />

        <h2 className="text-2xl font-bold text-kos-gold">Board status</h2>
        <TransparencyClaimBlocks ids={["C-STATUS-1", "C-STATUS-2"]} />

        <hr className="my-10 border-white/15" />

        <h2 className="text-2xl font-bold text-kos-gold">
          Model, KEI, and fair lines
        </h2>
        <ol className="mt-4 list-decimal space-y-3 pl-5 text-base leading-7 text-white/75">
          {(["C-KEI-2", "C-KEI-1", "C-KEI-3"] as const).map((id) => (
            <li key={id} data-claim={id}>
              {getTransparencyClaim(id).text}
            </li>
          ))}
        </ol>
        <TransparencyClaimBlocks
          ids={[
            "C-KEI-4",
            "C-KEI-5",
            "C-KEI-6",
            "C-KEI-7",
            "C-KEI-8",
            "C-KEI-9",
          ]}
        />

        <hr className="my-10 border-white/15" />

        <h2 className="text-2xl font-bold text-kos-gold">
          What confidence means — and how it is shown
        </h2>
        <TransparencyClaimBlocks
          ids={[
            "C-CONF-1",
            "C-CONF-2",
            "C-CONF-3",
            "C-CONF-4",
            "C-CONF-6",
            "C-CONF-7",
          ]}
        />

        <hr className="my-10 border-white/15" />

        <h2 className="text-2xl font-bold text-kos-gold">Data sources</h2>
        <TransparencyClaimList
          ids={[
            "C-DATA-1",
            "C-DATA-2",
            "C-DATA-3",
            "C-DATA-4",
            "C-DATA-5",
            "C-DATA-6",
            "C-DATA-7",
          ]}
        />

        <hr className="my-10 border-white/15" />

        <h2 className="text-2xl font-bold text-kos-gold">Update cadence</h2>
        <TransparencyClaimBlocks ids={["C-CAD-1", "C-CAD-2"]} />

        <hr className="my-10 border-white/15" />

        <h2 className="text-2xl font-bold text-kos-gold">
          {PERFORMANCE_PENDING_HEADING}
        </h2>
        <TransparencyClaimBlocks ids={["C-PERF-1", "C-PERF-2"]} />
        <div className="mt-4">
          <VerifiedPerformanceRecords />
        </div>

        <hr className="my-10 border-white/15" />

        <h2 className="text-2xl font-bold text-kos-gold">Known limitations</h2>
        <TransparencyClaimList
          ids={[
            "C-LIM-1",
            "C-LIM-2",
            "C-LIM-3",
            "C-LIM-5",
            "C-LIM-6",
            "C-LIM-8",
            "C-LIM-10",
          ]}
        />
        <p className="mt-4 text-base leading-7 text-white/75">
          Full limitation notes live on{" "}
          <Link
            href={LIMITATIONS_HREF}
            className="font-semibold text-kos-gold hover:underline"
          >
            /limitations
          </Link>
          .
        </p>

        <hr className="my-10 border-white/15" />

        <h2 className="text-2xl font-bold text-kos-gold">Go deeper</h2>
        <ul className="mt-4 space-y-3 text-base leading-7 text-white/75">
          <li>
            <Link
              href={LIMITATIONS_HREF}
              className="font-semibold text-kos-gold hover:underline"
            >
              Limitations
            </Link>{" "}
            — known shortfalls, board status, and what is not certified
          </li>
          <li>
            <Link
              href={MODEL_TRANSPARENCY_HREF}
              className="font-semibold text-kos-gold hover:underline"
            >
              Model Transparency
            </Link>{" "}
            — product-surface map (Model / KEI / Edge on each board)
          </li>
          <li>
            <Link
              href="/insights/doctrine"
              className="font-semibold text-kos-gold hover:underline"
            >
              Doctrine
            </Link>{" "}
            — house rules of the desk
          </li>
          <li>
            <Link
              href="/disclaimer"
              className="font-semibold text-kos-gold hover:underline"
            >
              Disclaimer
            </Link>{" "}
            — estimates, not advice
          </li>
        </ul>

        <p className="mt-12 text-base font-medium text-kos-gold">
          Built on Data. Driven by Edge.
        </p>
      </article>
      <SiteFooter />
    </main>
  );
}
