import { test, expect } from "@playwright/test";

// No fake provider and no fabricated connected state: test the real disconnected UI.
for (const device of [
  { name: "Android", ua: "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/131.0.0.0 Mobile Safari/537.36" },
  { name: "iPhone", ua: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1" },
]) {
  test(`${device.name}: restored Phantom selection still opens usable wallet choices`, async ({ browser, baseURL }) => {
    const context = await browser.newContext({ baseURL, userAgent: device.ua, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await context.addInitScript(() => localStorage.setItem("walletName", JSON.stringify("Phantom")));
    const page = await context.newPage();
    await page.goto("/learn?from=mobile");
    for (let attempt = 0; attempt < 2; attempt++) {
      if (attempt) await page.reload();
      await page.getByRole("button", { name: "Connect wallet", exact: true }).first().click();
      const dialog = page.getByRole("dialog", { name: "Connect a mobile wallet" });
      await expect(dialog).toBeVisible();
      for (const [label, host] of [["Phantom", "phantom.app"], ["Solflare", "solflare.com"]]) {
        const link = dialog.getByRole("link", { name: `Open in ${label}` });
        await expect(link).toBeInViewport();
        const href = new URL((await link.getAttribute("href"))!);
        expect(href.hostname).toBe(host);
        const app = new URL(decodeURIComponent(href.pathname.split("/").pop()!));
        expect(app.pathname).toBe("/learn");
        expect(app.searchParams.get("from")).toBe("mobile");
      }
      // Merely selecting/storing a wallet must not display a connected address.
      await expect(dialog).toContainText("approve the connection");
      await dialog.getByRole("button", { name: "Close wallet choices" }).click();
      await expect(dialog).toBeHidden();
    }
    await context.close();
  });
}
