// Downloads JSON from a URL. Never throws: network problems come back as { error }.
export async function fetchJson(url, { fetchFn = fetch, timeoutMs = 10000 } = {}) {
  try {
    const res = await fetchFn(url, {
      headers: { accept: 'application/json', 'user-agent': 'vibecheck-cli/0.1' },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (res.status === 404) return { status: 404, data: null };
    if (!res.ok) return { status: res.status, data: null, error: `HTTP ${res.status}` };
    return { status: res.status, data: await res.json() };
  } catch (err) {
    return { status: 0, data: null, error: err.message };
  }
}
