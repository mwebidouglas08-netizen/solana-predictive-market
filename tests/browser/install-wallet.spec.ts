import { test, expect } from "@playwright/test";
test("install manifest and uncached worker are served", async ({ page, request }) => {
  await page.goto("/learn");
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute("href", "/manifest.webmanifest");
  const manifest = await request.get("/manifest.webmanifest");
  expect(manifest.ok()).toBeTruthy();
  expect((await manifest.json()).display).toBe("standalone");
  expect((await request.get("/sw.js")).ok()).toBeTruthy();
  await page.getByRole("button", { name: "Install app", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Add to Home Screen");
});
test("mobile handoff offers actual wallet app URLs and explains session scope", async ({ browser }) => {
  const context = await browser.newContext({ userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)", viewport: { width: 390, height: 844 }, isMobile: true });
  const page = await context.newPage();
  await page.goto("/learn");
  await page.getByRole("button", { name: "Connect wallet", exact: true }).click();
  await expect(page.getByRole("link", { name: "Open in Phantom" })).toHaveAttribute("href", /^https:\/\/phantom.app\/ul\/browse\//);
  await expect(page.getByRole("link", { name: "Open in Solflare" })).toHaveAttribute("href", /^https:\/\/solflare.com\/ul\/v1\/browse\//);
  await expect(page.getByLabel("Open a real wallet")).toContainText("does not transfer that session");
  await context.close();
});
