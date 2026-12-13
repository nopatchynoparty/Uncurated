// Small fetch wrapper: JSON in, JSON out, the server's error message on failure,
// and one retry on a 5xx (the AI occasionally has a bad moment).

export async function postJSON<T>(url: string, body: unknown, retry = true): Promise<T> {
  const init: RequestInit = {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  };
  let res = await fetch(url, init).catch(() => null);
  if (retry && (!res || res.status >= 500)) {
    await new Promise((r) => setTimeout(r, 1200));
    res = await fetch(url, init).catch(() => null);
  }
  return readResponse<T>(res);
}

export async function readResponse<T>(res: Response | null): Promise<T> {
  if (!res) throw new Error("You seem to be offline. Check your connection and try again.");
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || "Something went wrong. Please try again.");
  }
  return data as T;
}
