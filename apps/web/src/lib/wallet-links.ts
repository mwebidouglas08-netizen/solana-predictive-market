export function walletBrowseLinks(currentUrl: string) {
  const url = new URL(currentUrl);
  if (url.protocol !== "https:" && !(url.protocol === "http:" && url.hostname === "localhost")) {
    throw new Error("Wallet handoff requires an HTTPS app URL");
  }
  // Preserve the current page/side, never pass authentication secrets or a pretend session.
  url.searchParams.set("walletReturn", "1");
  return {
    phantom: `https://phantom.app/ul/browse/${encodeURIComponent(url.href)}?ref=${encodeURIComponent(url.origin)}`,
    solflare: `https://solflare.com/ul/v1/browse/${encodeURIComponent(url.href)}?ref=${encodeURIComponent(url.origin)}`,
  };
}
