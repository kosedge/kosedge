import { LEGAL_DRAFT_MARKER, LEGAL_PAGE_STATUS } from "@/lib/legal/trust-ui";

export { LEGAL_DRAFT_MARKER, LEGAL_PAGE_STATUS };

/**
 * Renders a real HTML comment in the document (view-source visible) plus an
 * on-page draft banner. Legal pages also export LEGAL_PAGE_STATUS.
 */
export function LegalHtmlComment() {
  return (
    <div
      hidden
      data-testid="legal-draft-html-comment"
      dangerouslySetInnerHTML={{
        __html: `<!-- ${LEGAL_DRAFT_MARKER} -->`,
      }}
    />
  );
}

export function LegalDraftBanner() {
  return (
    <p
      data-testid="legal-draft-banner"
      className="mb-6 rounded-xl border border-kos-gold/40 bg-kos-gold/10 px-4 py-3 text-sm leading-6 text-kos-gold"
    >
      {LEGAL_DRAFT_MARKER}
    </p>
  );
}
