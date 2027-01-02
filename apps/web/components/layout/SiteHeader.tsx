import Image from "next/image";
import Link from "next/link";
import ProMobileNav from "@/components/pro/nav/ProMobileNav";
import PublicAccountNav from "@/components/layout/PublicAccountNav";
import {
  PUBLIC_MOBILE_NAV_LINKS,
  PUBLIC_PRIMARY_NAV,
} from "@/lib/customer-journey";

function PrimaryLinks() {
  return (
    <>
      {PUBLIC_PRIMARY_NAV.map((link) => (
        <Link key={link.href} className="hover:text-white" href={link.href}>
          {link.label}
        </Link>
      ))}
    </>
  );
}

export default function SiteHeader() {
  return (
    <header className="relative z-10">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-6 py-5">
        <Link href="/" className="flex min-w-0 items-center gap-3">
          <Image
            src="/brand/kosedge-logo.png"
            alt=""
            width={128}
            height={128}
            priority
            sizes="56px"
            className="h-12 w-12 sm:h-14 sm:w-14"
          />
          <div className="leading-tight">
            <div className="text-xl font-extrabold tracking-wide text-kos-text sm:text-2xl">
              KosEdge Analytics
            </div>
            <div className="mt-0.5 text-[11px] text-white/70 tracking-[0.12em] uppercase sm:text-xs">
              Built on Data. Driven by Edge.
            </div>
          </div>
        </Link>

        <nav
          aria-label="Primary"
          className="hidden lg:flex items-center gap-5 text-sm text-white/80"
        >
          <PrimaryLinks />
        </nav>

        <div className="flex items-center gap-2 sm:gap-3">
          <PublicAccountNav className="hidden md:block" />
          <Link
            href="/pro"
            className="inline-flex min-h-11 items-center rounded-xl bg-[#F5B942] px-4 py-2 text-sm font-semibold text-black shadow-[0_0_25px_rgba(245,185,66,0.35)] hover:opacity-90"
          >
            Pro
          </Link>
          <ProMobileNav
            showSports={false}
            menuTitle="Menu"
            className="lg:hidden"
            extraLinks={[...PUBLIC_MOBILE_NAV_LINKS]}
          />
        </div>
      </div>
    </header>
  );
}
