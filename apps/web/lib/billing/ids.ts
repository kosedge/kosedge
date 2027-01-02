export function stripeObjectId(
  value: string | { id?: string } | null | undefined,
): string | null {
  if (!value) return null;
  if (typeof value === "string") return value.length > 0 ? value : null;
  if (typeof value === "object" && typeof value.id === "string" && value.id) {
    return value.id;
  }
  return null;
}

export function unixToDate(unix: number | null | undefined): Date | null {
  if (typeof unix !== "number" || !Number.isFinite(unix) || unix <= 0) {
    return null;
  }
  return new Date(unix * 1000);
}
