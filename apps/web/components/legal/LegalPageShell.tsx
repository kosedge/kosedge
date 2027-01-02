import type { ReactNode } from "react";
import SiteHeader from "@/components/layout/SiteHeader";
import SiteFooter from "@/components/layout/SiteFooter";
import {
  LegalDraftBanner,
  LegalHtmlComment,
} from "@/components/legal/LegalDraftBanner";
import { LEGAL_DRAFT_MARKER, LEGAL_PAGE_STATUS } from "@/lib/legal/trust-ui";

export default function LegalPageShell({
  title,
  updated,
  children,
}: {
  title: string;
  updated?: string;
  children: ReactNode;
}) {
  return (
    <main
      className="min-h-screen bg-kos-black text-kos-text"
      data-legal-status={LEGAL_PAGE_STATUS}
    >
      {/* DRAFT – REQUIRES OWNER/COUNSEL REVIEW BEFORE LAUNCH */}
      <LegalHtmlComment />
      <SiteHeader />
      <article className="mx-auto max-w-3xl px-5 pt-10 pb-16 sm:px-6">
        <LegalDraftBanner />
        <h1 className="text-4xl font-extrabold tracking-tight">{title}</h1>
        {updated ? (
          <p className="mt-2 text-sm text-white/55">Last updated: {updated}</p>
        ) : null}
        {children}
      </article>
      <SiteFooter />
    </main>
  );
}

export { LEGAL_DRAFT_MARKER, LEGAL_PAGE_STATUS };
