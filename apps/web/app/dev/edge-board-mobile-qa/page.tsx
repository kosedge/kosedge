import { notFound } from "next/navigation";
import { getStaffAccessState } from "@/lib/auth/staff";
import EdgeBoardMobileQaClient from "./EdgeBoardMobileQaClient";

export const dynamic = "force-dynamic";

/**
 * T8 — unlisted staff QA gallery. PLAY/LEAN fixtures must not reach
 * subscribers. Staff-only; not a public forecast surface.
 */
export default async function EdgeBoardMobileQaPage() {
  if ((await getStaffAccessState()) !== "authorized") {
    notFound();
  }
  return <EdgeBoardMobileQaClient />;
}
