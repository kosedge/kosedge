import Link from "next/link";
import SiteHeader from "@/components/layout/SiteHeader";
import SiteFooter from "@/components/layout/SiteFooter";
import VerifiedPerformanceRecords from "@/components/VerifiedPerformanceRecords";
import {
  TransparencyClaimBlocks,
  TransparencyClaimList,
} from "@/components/TransparencyClaimBlocks";
import {
  METHODOLOGY_HREF,
  PERFORMANCE_PENDING_HEADING,
} from "@/lib/model-transparency-public";
import { MODEL_TRANSPARENCY_HREF } from "@/lib/model-transparency-hub";

export const metadata = {
  title: "Limitations",
  description:
    "Where KosEdge models stop: board status, unpublished performance, confidence as process not accuracy, data gaps, and tag locks.",
};

export default function LimitationsPage() {
  return (
    <main className="min-h-screen bg-kos-black text-kos-text">
      <SiteHeader />
      <article className="mx-auto max-w-3xl px-5 pt-10 pb-20 sm:px-6">
        <h1 className="text-4xl font-extrabold tracking-tight">Limitations</h1>
        <p className="mt-3 text-xl font-semibold text-kos-gold">
          Where the models stop
        </p>
        <p className="mt-4 text-base leading-7 text-white/80">
          Read this with{" "}
          <Link
            href={METHODOLOGY_HREF}
            className="font-semibold text-kos-gold hover:underline"
          >
            methodology
          </Link>{" "}
          before you subscribe. These are current product constraints, not a
          performance scorecard.
        </p>

        <div className="mt-8 flex flex-wrap gap-3">
          <Link
            href={METHODOLOGY_HREF}
            className="inline-flex rounded-xl bg-kos-gold px-5 py-3 text-sm font-semibold text-black hover:opacity-90"
          >
            Methodology
          </Link>
          <Link
            href={MODEL_TRANSPARENCY_HREF}
            className="inline-flex rounded-xl border border-kos-border bg-kos-surface/40 px-5 py-3 text-sm font-semibold text-kos-text hover:border-kos-gold/40"
          >
            Model Transparency
          </Link>
          <Link
            href="/disclaimer"
            className="inline-flex rounded-xl border border-kos-border bg-kos-surface/40 px-5 py-3 text-sm font-semibold text-kos-text hover:border-kos-gold/40"
          >
            Disclaimer
          </Link>
        </div>

        <hr className="my-10 border-white/15" />

        <h2 className="text-2xl font-bold text-kos-gold">
          Board status and certification
        </h2>
        <TransparencyClaimBlocks
          ids={["C-STATUS-1", "C-STATUS-2", "C-STATUS-3", "C-LIM-4"]}
        />

        <hr className="my-10 border-white/15" />

        <h2 className="text-2xl font-bold text-kos-gold">
          {PERFORMANCE_PENDING_HEADING}
        </h2>
        <TransparencyClaimBlocks ids={["C-PERF-1", "C-PERF-2", "C-LIM-7"]} />
        <div className="mt-4">
          <VerifiedPerformanceRecords />
        </div>

        <hr className="my-10 border-white/15" />

        <h2 className="text-2xl font-bold text-kos-gold">
          KEI publish constraints
        </h2>
        <TransparencyClaimBlocks
          ids={["C-KEI-3", "C-KEI-5", "C-KEI-7", "C-KEI-8", "C-CAD-2"]}
        />

        <hr className="my-10 border-white/15" />

        <h2 className="text-2xl font-bold text-kos-gold">
          Confidence is not accuracy
        </h2>
        <TransparencyClaimBlocks
          ids={["C-CONF-1", "C-CONF-3", "C-CONF-4", "C-CONF-6"]}
        />

        <hr className="my-10 border-white/15" />

        <h2 className="text-2xl font-bold text-kos-gold">
          Tag and stake locks
        </h2>
        <TransparencyClaimList
          ids={["C-LIM-1", "C-LIM-2", "C-LIM-3", "C-LIM-10"]}
        />

        <hr className="my-10 border-white/15" />

        <h2 className="text-2xl font-bold text-kos-gold">Data gaps</h2>
        <TransparencyClaimList
          ids={[
            "C-DATA-1",
            "C-DATA-3",
            "C-DATA-6",
            "C-DATA-7",
            "C-LIM-5",
            "C-LIM-6",
            "C-LIM-9",
            "C-KEI-9",
          ]}
        />

        <hr className="my-10 border-white/15" />

        <p className="text-base leading-7 text-white/75">
          Mechanism and sources:{" "}
          <Link
            href={METHODOLOGY_HREF}
            className="font-semibold text-kos-gold hover:underline"
          >
            Methodology
          </Link>
          .
        </p>

        <p className="mt-12 text-base font-medium text-kos-gold">
          Built on Data. Driven by Edge.
        </p>
      </article>
      <SiteFooter />
    </main>
  );
}
