import type { Metadata } from "next";
import { Providers } from "@/app/providers";
import { noIndexMetadata } from "@/lib/seo";

export const metadata: Metadata = noIndexMetadata({
  title: "Account",
  description: "Sign in or create a Kos Edge Analytics account.",
});

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <Providers>{children}</Providers>;
}
