// Use the deployment's same-origin API. Never direct browser requests
// to a development or externally configured localhost endpoint.
export const API_URL = "/api";

async function getJson<T>(path: string): Promise<T | null> {
  const res = await fetch(`${API_URL}${path}`, { cache: "no-store", signal: AbortSignal.timeout(10000) });
  if (!res.ok) throw new Error(`API ${path} failed: ${res.status}`);
  return res.json() as Promise<T>;
}

export async function fetchApiMarkets(limit = 50) {
  return getJson<{ markets: any[] }>(`/markets?limit=${limit}`);
}

export async function fetchApiMarketTx(pda: string, limit = 50) {
  return getJson<{ tx: any[] }>(`/markets/${pda}/tx?limit=${limit}`);
}
