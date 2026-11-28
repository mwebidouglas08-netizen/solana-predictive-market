export const API_URL = process.env.NEXT_PUBLIC_API_URL;

async function getJson<T>(path: string): Promise<T | null> {
  if (!API_URL) return null;
  const res = await fetch(`${API_URL}${path}`, { cache: "no-store" });
  if (!res.ok) throw new Error(`API ${path} failed: ${res.status}`);
  return res.json() as Promise<T>;
}

export async function fetchApiMarkets(limit = 50) {
  return getJson<{ markets: any[] }>(`/markets?limit=${limit}`);
}

export async function fetchApiMarketTx(pda: string, limit = 50) {
  return getJson<{ tx: any[] }>(`/markets/${pda}/tx?limit=${limit}`);
}
