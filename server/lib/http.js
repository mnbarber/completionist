// Shared JSON fetch with a default timeout so stalled upstream services cannot hang a request.
export async function fetchJson(url, { headers, timeout = 15_000, label = 'Upstream' } = {}) {
  const response = await fetch(url, {
    headers,
    signal: AbortSignal.timeout(timeout),
  });
  if (!response.ok) {
    const err = new Error(`${label} returned ${response.status}`);
    err.status = response.status;
    throw err;
  }
  return response.json();
}
