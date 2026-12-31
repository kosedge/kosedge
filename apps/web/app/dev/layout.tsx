import type { Metadata } from "next";
import { noIndexMetadata } from "@/lib/seo";

export const metadata: Metadata = noIndexMetadata({
  title: "Internal QA",
});

export default function DevLayout({ children }: { children: React.ReactNode }) {
  return children;
}
