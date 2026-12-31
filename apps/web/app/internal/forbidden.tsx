export default function InternalForbidden() {
  return (
    <div className="mx-auto max-w-lg px-6 py-24 text-center">
      <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-kos-gold">
        Staff only
      </p>
      <h1 className="mt-3 text-2xl font-bold">Forbidden</h1>
      <p className="mt-3 text-sm text-white/65">
        This ops dashboard is limited to staff administrators.
      </p>
    </div>
  );
}
