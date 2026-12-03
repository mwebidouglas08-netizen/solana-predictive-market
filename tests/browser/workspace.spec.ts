import { test, expect } from "@playwright/test";

// Explicit browser-test fixtures only. These are never seeded into production or Supabase.
const markets = [
  {
    market_pda: "11111111111111111111111111111111",
    market_id: "101",
    market_name: "Browser fixture: an open question",
    end_ts: "2099-01-01T00:00:00Z",
    resolved: false,
    winning_side: 0,
    initial_price_bps: 6200,
  },
  {
    market_pda: "So11111111111111111111111111111111111111112",
    market_id: "102",
    market_name: "Browser fixture: a settled question",
    end_ts: "2020-01-01T00:00:00Z",
    resolved: true,
    winning_side: 1,
    initial_price_bps: 4500,
  },
];
test.beforeEach(async ({ page }) => {
  await page.route("**/api/markets**", (route) => {
    const url = new URL(route.request().url());
    const offset = Number(url.searchParams.get("offset") ?? 0);

    return route.fulfill({
      json: {
        markets: markets.slice(offset, offset + 200),
      },
    });
  });
});
test("market search, filters, sorting and persistent watchlist", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: markets[0].market_name }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Save market 101 to watchlist", exact: true })
    .click();
  await page.getByRole("button", { name: "Watchlist", exact: true }).click();
  await expect(page.locator(".market-card")).toHaveCount(1);
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Remove market 101 from watchlist" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Resolved", exact: true }).click();
  await expect(page.locator(".market-card")).toHaveCount(1);
  await expect(
    page.getByRole("heading", { name: markets[1].market_name }),
  ).toBeVisible();
  await page.getByRole("button", { name: "All markets", exact: true }).click();
  await page.getByRole("combobox", { name: "Sort markets" }).selectOption("id");
  await expect(page.locator(".market-card").first()).toContainText(
    markets[1].market_name,
  );
  await page
    .getByRole("textbox", { name: "Search markets" })
    .fill("no matching question");
  await expect(
    page.getByRole("heading", { name: "No matches. New possibilities await." }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(page.locator(".market-card")).toHaveCount(2);
  await expect(page.locator(".seed-label").first()).toContainText(
    "not a live quote",
  );
  expect(errors).toEqual([]);
});
test("creation form, wallet dialog, portfolio and guide work without a wallet", async ({
  page,
}) => {
  await page.goto("/create");
  await page
    .getByLabel("Market question")
    .fill("Will a browser fixture render?");
  await expect(
    page.getByRole("button", { name: "Create market on-chain" }),
  ).toHaveCount(0);
  await page
    .getByRole("button", { name: "Select Wallet", exact: true })
    .first()
    .click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.locator(".wallet-adapter-modal-button-close").click();
  await page.goto("/portfolio");
  await expect(
    page.getByRole("heading", { name: "Your wallet is your account." }),
  ).toBeVisible();
  await page.goto("/learn");
  await page
    .getByText("What fees and slippage apply?", { exact: true })
    .click();
  await expect(page.locator("details[open]")).toContainText("2% fee");
  await page.goto("/activity");
  await expect(
    page.getByRole("heading", { name: "Your story starts with a position." }),
  ).toBeVisible();
});
test("all primary pages fit the viewport and expose keyboard navigation", async ({
  page,
}) => {
  for (const route of [
    "/",
    "/create",
    "/portfolio",
    "/activity",
    "/learn",
    "/market/11111111111111111111111111111111?side=no",
  ]) {
    await page.goto(route);
    await expect(page.locator("h1")).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      route,
    ).toBe(true);
    await expect(
      page.getByRole("link", { name: "Skip to content" }),
    ).toHaveAttribute("href", "#main-content");
  }
});
test("invalid market addresses produce a not-found page", async ({ page }) => {
  const response = await page.goto("/market/not-a-solana-address");
  expect(response?.status()).toBe(404);
});
