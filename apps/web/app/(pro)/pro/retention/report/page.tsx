import RetentionShell from "@/components/retention/RetentionShell";
import ReportPanel from "@/components/retention/ReportPanel";

export const dynamic = "force-dynamic";

export default function RetentionReportPage() {
  return (
    <RetentionShell current="/pro/retention/report">
      <ReportPanel />
    </RetentionShell>
  );
}
