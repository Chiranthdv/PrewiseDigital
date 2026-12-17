export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public code: string,
    public details?: Array<{ path: string; message: string }>,
  ) {
    super(message);
  }
}

export async function api<T>(
  path: string,
  opts: { method?: string; body?: unknown; userId?: string } = {},
): Promise<T> {
  const res = await fetch(path, {
    method: opts.method ?? "GET",
    headers: {
      "content-type": "application/json",
      ...(opts.userId ? { "x-user-id": opts.userId } : {}),
    },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  const json = await res.json().catch(() => null);
  if (!res.ok) {
    const e = json?.error;
    throw new ApiError(e?.message ?? "Request failed", res.status, e?.code ?? "UNKNOWN", Array.isArray(e?.details) ? e.details : undefined);
  }
  return json.data as T;
}
