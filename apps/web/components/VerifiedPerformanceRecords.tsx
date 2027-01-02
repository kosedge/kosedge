import {
  loadShippedApprovedPerformanceRecords,
  selectApprovedRecords,
  type VerifiedPerformanceRecord,
} from "@/lib/verified-performance-records";

function formatSample(n: number | undefined): string {
  if (n == null) return "—";
  return String(n);
}

/**
 * Renders independently approved performance rows only.
 * Empty or unapproved config → render nothing (no table, no placeholder stats).
 */
export default function VerifiedPerformanceRecords({
  records,
}: {
  records?: readonly unknown[] | null;
} = {}) {
  const rows: VerifiedPerformanceRecord[] =
    records === undefined
      ? loadShippedApprovedPerformanceRecords()
      : selectApprovedRecords(records);

  if (rows.length === 0) return null;

  return (
    <div
      data-testid="verified-performance-records"
      className="overflow-x-auto rounded-2xl border border-white/10"
    >
      <table className="w-full min-w-[640px] text-left text-sm">
        <thead>
          <tr className="border-b border-white/10 text-xs uppercase tracking-wide text-white/45">
            <th className="px-4 py-3 font-medium">Record</th>
            <th className="px-4 py-3 font-medium">Sport / season</th>
            <th className="px-4 py-3 font-medium">Market</th>
            <th className="px-4 py-3 font-medium">Value</th>
            <th className="px-4 py-3 font-medium">n</th>
            <th className="px-4 py-3 font-medium">Validation</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={row.id}
              data-record-id={row.id}
              className="border-b border-white/5 last:border-0"
            >
              <td className="px-4 py-3 text-white/90">{row.label}</td>
              <td className="px-4 py-3 text-white/65">
                {row.sport} {row.season}
              </td>
              <td className="px-4 py-3 text-white/65">{row.market}</td>
              <td className="px-4 py-3 font-medium text-kos-text">
                {row.value}
              </td>
              <td className="px-4 py-3 text-white/65">{formatSample(row.n)}</td>
              <td className="px-4 py-3 text-white/55">
                {row.independentValidationId}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
