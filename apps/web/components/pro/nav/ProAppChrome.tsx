import Image from "next/image";
import Link from "next/link";
import ProMobileNav, {
  type ProNavLink,
} from "@/components/pro/nav/ProMobileNav";
import PublicAccountNav from "@/components/layout/PublicAccountNav";
import { PRO_BILLING_HREF } from "@/lib/pro/billing-href";

const DESKTOP_LINKS: ProNavLink[] = [
  { href: "/pro", label: "Home" },
  { href: "/insights", label: "Insights" },
  { href: "/pro/onboarding", label: "Preferences" },
  { href: "/account", label: "Account" },
  { href: PRO_BILLING_HREF, label: "Billing" },
  { href: "/support", label: "Support" },
];

export default function ProAppChrome({
  children,
  activeSport,
  title = "Pro",
}: {
  children: React.ReactNode;
  activeSport?: string;
  title?: string;
}) {
  return (
    <div className="min-h-screen bg-kos-black text-kos-text">
      <header className="sticky top-0 z-40 border-b border-kos-border/80 bg-kos-black/90 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Link
            href="/pro"
            className="flex min-h-11 min-w-0 items-center gap-2.5"
          >
            <Image
              src="/brand/kosedge-logo.png"
              alt="Kos Edge Analytics"
              width={160}
              height={48}
              priority
              className="h-10 w-auto sm:h-11"
            />
            <div className="leading-tight">
              <div className="text-base font-extrabold tracking-wide sm:text-lg">
                KosEdge {title}
              </div>
              <div className="text-[10px] uppercase tracking-[0.14em] text-white/55">
                Built on Data. Driven by Edge.
              </div>
            </div>
          </Link>

          <nav
            className="hidden items-center gap-4 text-sm text-white/70 md:flex"
            aria-label="Pro"
          >
            {DESKTOP_LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="hover:text-white"
              >
                {link.label}
              </Link>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <PublicAccountNav className="hidden sm:block" />
            <ProMobileNav
              activeSport={activeSport}
              extraLinks={DESKTOP_LINKS}
            />
          </div>
        </div>
      </header>
      {children}
    </div>
  );
}
