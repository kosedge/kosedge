import CfbEdgeBoardUnavailable from "@/components/CfbEdgeBoardUnavailable";
import { isCfbEdgeBoardCustomerEnabled } from "@/lib/cfb-edge-board-public";
import dynamic from "next/dynamic";

const EdgeBoard = dynamic(() => import("@/components/EdgeBoard"), {
  loading: () => <HomeBoardFallback />,
});

function HomeBoardFallback() {
  return (
    <div className="lg:col-span-5 self-start min-w-0">
      <div
        className="relative p-3 sm:p-4 min-w-0"
        role="status"
        aria-live="polite"
      >
        <p className="rounded-2xl border border-white/12 bg-black/30 p-6 text-sm text-gray-300">
          Loading Edge Board…
        </p>
      </div>
    </div>
  );
}

/**
 * Homepage board column. Coming Soon (current lock) stays a light server
 * component. The full client Edge Board chunk loads only if CFB public
 * numbers are re-enabled.
 */
export default function HomeEdgePreview() {
  if (!isCfbEdgeBoardCustomerEnabled()) {
    return (
      <div className="lg:col-span-5 self-start min-w-0">
        <div className="relative p-3 sm:p-4 min-w-0">
          <CfbEdgeBoardUnavailable compact />
        </div>
      </div>
    );
  }

  return <EdgeBoard variant="home" />;
}
