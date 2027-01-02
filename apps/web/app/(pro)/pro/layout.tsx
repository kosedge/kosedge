import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Providers } from "@/app/providers";
import { getProAccessState } from "@/lib/auth/pro";
import { safeAuthCallbackUrl } from "@/lib/auth/safe-callback-url";
import { isPublicProPath } from "@/lib/pro-public-paths";
import { noIndexMetadata } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  const pathname = (await headers()).get("x-pathname");
  if (isPublicProPath(pathname)) {
    return {
      title: "Pro",
      description: "Kos Edge Analytics Pro desk.",
    };
  }
  return noIndexMetadata({
    title: "Pro",
    description: "Kos Edge Analytics Pro desk.",
  });
}

export default async function ProRootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = (await headers()).get("x-pathname");
  // Soft-launch docs (e.g. NFL launch notes) stay open without Pro wall.
  if (!isPublicProPath(pathname)) {
    const access = await getProAccessState();
    if (access === "unauthenticated") {
      const callback = encodeURIComponent(
        safeAuthCallbackUrl(pathname, "/pro"),
      );
      redirect(`/auth/signin?callbackUrl=${callback}`);
    }
    if (access !== "authorized") {
      redirect("/pricing");
    }
  }
  return <Providers>{children}</Providers>;
}
