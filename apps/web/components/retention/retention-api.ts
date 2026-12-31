export async function retentionFetch<T>(
  path: string,
  init?: RequestInit,
): Promise<
  { ok: true; data: T } | { ok: false; status: number; error: string }
> {
  const res = await fetch(path, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
    cache: "no-store",
  });
  let data: { error?: string } & T;
  try {
    data = (await res.json()) as { error?: string } & T;
  } catch {
    return { ok: false, status: res.status, error: "invalid response" };
  }
  if (!res.ok) {
    return {
      ok: false,
      status: res.status,
      error: data.error ?? `request failed (${res.status})`,
    };
  }
  return { ok: true, data };
}
