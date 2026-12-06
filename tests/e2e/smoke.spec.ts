import { expect, test } from "@playwright/test";

test.describe("KYR cross-browser smoke suite", () => {
  test("home, topics, mocked text chat, Help, Case status, and responsive layout", async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on("pageerror", (err) => consoleErrors.push(err.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") {
        consoleErrors.push(msg.text());
      }
    });

    await page.route("**/api/chat", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          reply:
            "Under the Payment of Wages Act, wages must be paid on time. Call NALSA 15100 for free legal aid.",
          isFallback: true,
          sources: [],
        }),
      });
    });

    // 1. Mobile width (390px) — no horizontal scroll
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await expect(page.locator("h1")).toBeVisible();
    const mobileOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(mobileOverflow).toBe(false);

    // 2. Desktop width (1440px) — no horizontal scroll
    await page.setViewportSize({ width: 1440, height: 900 });
    const desktopOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(desktopOverflow).toBe(false);

    // 3. Topic switching
    const topicSelect = page.locator("#topbar-topic-select");
    await expect(topicSelect).toBeVisible();
    await topicSelect.selectOption("labour");
    await expect(topicSelect).toHaveValue("labour");

    // 4. Text chat against mocked /api/chat
    const input = page.locator("textarea").first();
    await input.fill("I have not been paid for 3 months");
    await input.press("Enter");
    await expect(
      page.getByText(/Payment of Wages Act/i).first()
    ).toBeVisible();

    // 5. Case status page renders
    await page.getByRole("button", { name: /Case status/i }).first().click();
    await expect(page.getByText(/Case status/i).first()).toBeVisible();

    // 6. Help page renders
    await page.getByRole("button", { name: /Help/i }).first().click();
    await expect(page.getByText(/NALSA/i).first()).toBeVisible();

    expect(consoleErrors).toEqual([]);
  });
});
