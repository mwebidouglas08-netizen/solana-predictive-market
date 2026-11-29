import { test, expect } from "@playwright/test";
test("creation defaults explicitly to an unfunded market and explains collateral requirements", async ({ page }) => {
  await page.goto("/create");
  await expect(page.getByLabel(/Starting liquidity/)).toHaveValue("0");
  await expect(page.getByText(/An unfunded market has no trading liquidity/)).toBeVisible();
  await expect(page.getByText(/SOL pays rent and fees separately/)).toBeVisible();
  await expect(page.getByText("3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ", { exact: true })).toBeVisible();
});
