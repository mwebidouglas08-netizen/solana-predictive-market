// Fetch every page before advancing the cursor. A failed page/write must leave it unchanged.
export async function collectSignatures<T extends { signature: string }>(
  fetchPage: (options: { limit: number; before?: string; until?: string }) => Promise<T[]>,
  limit: number,
  until?: string,
): Promise<T[]> {
  const result: T[] = [];
  let before: string | undefined;
  while (true) {
    const page = await fetchPage({ limit, before, until });
    result.push(...page);
    if (page.length < limit) return result;
    const next = page[page.length - 1].signature;
    if (next === before) throw new Error("RPC pagination did not advance");
    before = next;
  }
}
