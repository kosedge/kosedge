import Link from "next/link";
import {
  ENTERTAINMENT_NOTICE,
  HELP_PHONE_LABEL,
  HELP_PHONE_TEL,
  TRUST_FOOTER_LINKS,
} from "@/lib/legal/trust-ui";
import CookieSettingsButton from "@/components/legal/CookieSettingsButton";

export default function SiteFooter({
  tagline = "Built on Data. Driven by Edge.",
}: {
  tagline?: string;
}) {
  return (
    <footer className="relative z-10 border-t border-white/10 bg-black/35 backdrop-blur">
      <div className="mx-auto max-w-6xl px-5 py-8 sm:px-6">
        <nav
          aria-label="Legal"
          className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-sm text-white/75"
        >
          {TRUST_FOOTER_LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="hover:text-kos-gold transition"
            >
              {link.label}
            </Link>
          ))}
          <CookieSettingsButton />
        </nav>
        <p className="mt-4 text-center text-sm font-medium text-kos-gold">
          {tagline}
        </p>
        <p className="mt-2 text-center text-xs text-white/50">
          21+ only. {ENTERTAINMENT_NOTICE} Help:{" "}
          <a
            href={HELP_PHONE_TEL}
            className="font-semibold text-kos-gold/80 hover:underline"
          >
            {HELP_PHONE_LABEL}
          </a>
        </p>
        <p className="mt-2 text-center text-xs text-white/70">
          © {new Date().getFullYear()} KosEdge Analytics
        </p>
      </div>
    </footer>
  );
}
