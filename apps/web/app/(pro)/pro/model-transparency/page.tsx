import Link from "next/link";
import NflProShell from "@/components/pro/nfl/NflProShell";
import VerifiedPerformanceRecords from "@/components/VerifiedPerformanceRecords";
import { TransparencyClaimBlocks } from "@/components/TransparencyClaimBlocks";
import { publicPageMetadata } from "@/lib/seo";
import {
  MODEL_TRANSPARENCY_CONTRACT,
  MODEL_TRANSPARENCY_DONT,
  MODEL_TRANSPARENCY_FOOTER_LINKS,
  MODEL_TRANSPARENCY_GLOSSARY,
  MODEL_TRANSPARENCY_ONE_LINER,
  MODEL_TRANSPARENCY_SHOW,
  MODEL_TRANSPARENCY_TITLE,
} from "@/lib/model-transparency-hub";
import { PERFORMANCE_PENDING_HEADING } from "@/lib/model-transparency-public";

export const metadata = publicPageMetadata({
  title: MODEL_TRANSPARENCY_TITLE,
  description: MODEL_TRANSPARENCY_ONE_LINER,
  path: "/pro/model-transparency",
});

export default function ModelTransparencyPage() {
  return (
    <NflProShell
      pageTitle="Model Transparency"
      pageSubtitle="How KosEdge model, handicap, and product surfaces work — in one place. Performance reporting is pending independent validation."
      actions={
        <>
          <Link
            href="/methodology"
            className="rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-sm hover:border-kos-gold/35"
          >
            Methodology
          </Link>
          <Link
            href="/limitations"
            className="rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-sm hover:border-kos-gold/35"
          >
            Limitations
          </Link>
          <Link
            href="#glossary"
            className="rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-sm hover:border-kos-gold/35"
          >
            Surface guide
          </Link>
        </>
      }
    >
      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-10">
        <section aria-labelledby="historical-performance">
          <h2
            id="historical-performance"
            className="text-lg font-semibold text-kos-gold"
          >
            {PERFORMANCE_PENDING_HEADING}
          </h2>
          <TransparencyClaimBlocks ids={["C-PERF-1", "C-PERF-2"]} />
          <div className="mt-4">
            <VerifiedPerformanceRecords />
          </div>
        </section>

        <section className="mt-10" aria-labelledby="board-status">
          <h2 id="board-status" className="text-lg font-semibold text-kos-gold">
            Board status
          </h2>
          <TransparencyClaimBlocks ids={["C-STATUS-1"]} />
        </section>

        <section
          className="mt-12 border-t border-white/10 pt-10"
          aria-labelledby="core-contract"
        >
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-kos-gold">
            Product map
          </p>
          <h2
            id="core-contract"
            className="mt-2 text-xl font-semibold text-kos-gold"
          >
            Core contract
          </h2>
          <p className="mt-2 text-sm text-kos-text/60">
            {MODEL_TRANSPARENCY_ONE_LINER}.
          </p>
          <dl className="mt-4 space-y-4">
            {MODEL_TRANSPARENCY_CONTRACT.map((row) => (
              <div
                key={row.term}
                className="rounded-xl border border-white/10 bg-black/25 px-4 py-3"
              >
                <dt className="text-sm font-semibold text-kos-text">
                  {row.term}
                </dt>
                <dd className="mt-1 text-sm leading-relaxed text-kos-text/70">
                  {row.meaning}
                </dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="mt-10" aria-labelledby="show-vs-dont">
          <h2 id="show-vs-dont" className="text-xl font-semibold text-kos-gold">
            What we show vs what we don&apos;t
          </h2>
          <p className="mt-3 text-sm font-semibold uppercase tracking-[0.12em] text-kos-text/45">
            We show
          </p>
          <ul className="mt-2 list-disc space-y-2 pl-5 text-sm leading-relaxed text-kos-text/75">
            {MODEL_TRANSPARENCY_SHOW.map((line) => (
              <li key={line.text}>{line.text}</li>
            ))}
          </ul>
          <p className="mt-5 text-sm font-semibold uppercase tracking-[0.12em] text-kos-text/45">
            We don&apos;t
          </p>
          <ul className="mt-2 list-disc space-y-2 pl-5 text-sm leading-relaxed text-kos-text/75">
            {MODEL_TRANSPARENCY_DONT.map((line) => (
              <li key={line.text}>{line.text}</li>
            ))}
          </ul>
        </section>

        <section
          id="glossary"
          className="mt-10 scroll-mt-28"
          aria-labelledby="glossary-heading"
        >
          <h2
            id="glossary-heading"
            className="text-xl font-semibold text-kos-gold"
          >
            Surface guide
          </h2>
          <p className="mt-2 text-sm text-kos-text/60">
            What each board is — and is not. Jump:
          </p>
          <nav
            aria-label="Surface glossary"
            className="mt-3 flex flex-wrap gap-2"
          >
            {MODEL_TRANSPARENCY_GLOSSARY.map((entry) => (
              <a
                key={entry.id}
                href={`#${entry.id}`}
                className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs font-medium text-kos-text/80 hover:border-kos-gold/40 hover:text-kos-gold"
              >
                {entry.title}
              </a>
            ))}
          </nav>
          <div className="mt-6 space-y-5">
            {MODEL_TRANSPARENCY_GLOSSARY.map((entry) => (
              <article
                key={entry.id}
                id={entry.id}
                className="scroll-mt-28 rounded-xl border border-white/10 bg-black/25 px-4 py-4"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="text-base font-semibold text-kos-text">
                    {entry.title}
                  </h3>
                  {entry.href ? (
                    <Link
                      href={entry.href}
                      className="text-xs font-medium text-kos-gold/80 hover:text-kos-gold hover:underline"
                    >
                      Open →
                    </Link>
                  ) : null}
                </div>
                <ul className="mt-2 space-y-1.5 text-sm leading-relaxed text-kos-text/70">
                  {entry.lines.map((line) => (
                    <li key={line.text}>{line.text}</li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
        </section>

        <footer className="mt-10 border-t border-white/10 pt-6">
          <nav
            aria-label="Related"
            className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-kos-text/60"
          >
            {MODEL_TRANSPARENCY_FOOTER_LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="hover:text-kos-gold"
              >
                {link.label}
              </Link>
            ))}
          </nav>
        </footer>
      </main>
    </NflProShell>
  );
}
