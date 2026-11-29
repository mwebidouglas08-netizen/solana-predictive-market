// Fetch every page before advancing a live cursor.
// The caller only advances its cursor after all returned signatures are persisted.
export async function collectSignatures<T extends { signature: string }>(
  fetchPage: (options: {
    limit: number;
    before?: string;
    until?: string;
  }) => Promise<T[]>,
  limit: number,
  until?: string,
): Promise<T[]> {
  const result: T[] = [];
  let before: string | undefined;

  while (true) {
    const page = await fetchPage({ limit, before, until });

    if (page.length === 0) return result;

    result.push(...page);

    if (page.length < limit) return result;

    const next = page[page.length - 1].signature;

    if (next === before) {
      throw new Error("RPC pagination did not advance");
    }

    before = next;
  }
}
