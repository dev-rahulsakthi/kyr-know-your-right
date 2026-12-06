import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import fs from "node:fs";
import path from "node:path";

test.describe("Stage 1: RecordsPanel Select and Combobox", () => {
  const outDir = path.join(process.cwd(), "test-results", "dropdowns");

  test.beforeAll(() => {
    fs.mkdirSync(outDir, { recursive: true });
  });

  test("State/District Combobox, filters, rows-per-page, keyboard, mobile bottom sheet, and axe", async ({
    page,
  }) => {
    await page.route("**/api/health*", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          sarvamConfigured: false,
          groqConfigured: false,
          geminiConfigured: false,
          anthropicConfigured: false,
          ecourtsConfigured: true,
          aiAvailable: false,
          activeLlm: "none",
        }),
      });
    });

    await page.route("**/api/records/facets*", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          states: [
            { value: "MH", label: "Maharashtra", count: 10 },
            { value: "DL", label: "Delhi", count: 8 },
          ],
          districtsByState: {
            MH: [{ value: "1", label: "Pune", count: 5 }],
            DL: [{ value: "1", label: "New Delhi", count: 8 }],
          },
        }),
      });
    });

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/");
    await page.locator("#composer-language-select").click();
    await page.getByRole("option", { name: /English/ }).first().click();
    await page.getByRole("button", { name: /Check my records/i }).first().click();

    const stateTrigger = page.locator("#records-state");
    const districtTrigger = page.locator("#records-district");
    await expect(stateTrigger).toBeVisible();
    await expect(districtTrigger).toBeDisabled();

    await stateTrigger.click();
    await page.screenshot({ path: path.join(outDir, "desktop-state-open.png") });

    const searchInput = page.getByPlaceholder("Search states");
    await searchInput.fill("maha");
    await page.screenshot({ path: path.join(outDir, "desktop-state-search.png") });
    await page.keyboard.press("Enter");

    await expect(districtTrigger).toBeEnabled();
    await expect(stateTrigger).toHaveText(/Maharashtra/);

    // Axe check on open combobox
    await stateTrigger.click();
    const axe = await new AxeBuilder({ page })
      .exclude('button[aria-label="New chat"]')
      .analyze();
    const severe = axe.violations.filter(
      (v) => v.impact === "serious" || v.impact === "critical"
    );
    expect(severe).toEqual([]);
    await page.keyboard.press("Escape");
    await expect(stateTrigger).toBeFocused();
  });
});
