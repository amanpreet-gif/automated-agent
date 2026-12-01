import { supabase } from "./supabase";

export class ApiError extends Error {
  constructor(message: string, public status: number, public code?: string) {
    super(message);
  }
}

interface Options { method?: string; body?: unknown; rawBody?: BodyInit; contentType?: string; auth?: boolean }

/** Every request to our Express backend goes through here: adds the Supabase token, unwraps { success, data }. */
export async function api<T>(path: string, opts: Options = {}): Promise<T> {
  const headers: Record<string, string> = {};
  if (opts.auth !== false) {
    const { data } = await supabase.auth.getSession();
    if (data.session) headers.Authorization = `Bearer ${data.session.access_token}`;
  }
  let body: BodyInit | undefined;
  if (opts.rawBody) {
    body = opts.rawBody;
    if (opts.contentType) headers["Content-Type"] = opts.contentType;
  } else if (opts.body !== undefined) {
    body = JSON.stringify(opts.body);
    headers["Content-Type"] = "application/json";
  }

  let res: Response;
  try {
    res = await fetch(`/api${path}`, { method: opts.method ?? "GET", headers, body });
  } catch {
    throw new ApiError("Cannot reach the server. Is it running on port 4000?", 0);
  }
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.success) {
    throw new ApiError(json?.error?.message ?? `Request failed (HTTP ${res.status})`, res.status, json?.error?.code);
  }
  return json.data as T;
}
