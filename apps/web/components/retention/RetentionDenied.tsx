export default function RetentionDenied({ error }: { error: string }) {
  return (
    <section className="rounded-2xl border border-kos-border bg-kos-surface/30 p-5">
      <h2 className="text-lg font-semibold">Pro required</h2>
      <p className="mt-2 text-sm text-kos-text/70">{error}</p>
    </section>
  );
}
