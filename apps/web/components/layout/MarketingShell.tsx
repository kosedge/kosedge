import SiteFooter from "@/components/layout/SiteFooter";
import SiteHeader from "@/components/layout/SiteHeader";

export default function MarketingShell({
  children,
  articleClassName = "mx-auto max-w-3xl px-5 pt-10 pb-16 sm:px-6",
}: {
  children: React.ReactNode;
  articleClassName?: string;
}) {
  return (
    <div className="min-h-screen bg-kos-black text-kos-text">
      <SiteHeader />
      <main id="main-content">
        <article className={articleClassName}>{children}</article>
      </main>
      <SiteFooter />
    </div>
  );
}
