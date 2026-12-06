import { test, expect } from "@playwright/test";

test.describe("M improvements smoke checks", () => {
  test("offline.html renders verified helplines", async ({ page }) => {
    await page.goto("/offline.html");
    for (const num of ["15100", "112", "181", "1098", "1930", "1915"]) {
      await expect(page.locator(`a[href="tel:${num}"]`)).toBeVisible();
    }
  });

  test("503 from /api/chat shows service-down-notice and keeps composer usable", async ({
    page,
  }) => {
    await page.route("**/api/chat", async (route) => {
      await route.fulfill({
        status: 503,
        contentType: "application/json",
        body: JSON.stringify({ error: "Service unavailable" }),
      });
    });

    await page.goto("/");
    const composer = page.locator("#kyr-composer");
    await composer.fill("What are my rights if salary is unpaid?");
    await composer.press("Enter");

    await expect(page.getByTestId("service-down-notice")).toBeVisible();
    await expect(composer).toBeEnabled();
  });
});
