import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test.describe("Accessibility checks", () => {
  test("Home, Help, Settings, and Privacy and about have no serious or critical axe violations", async ({
    page,
  }) => {
    await page.goto("/");
    await page.waitForLoadState("networkidle");

    const checkCurrentView = async (label: string) => {
      const results = await new AxeBuilder({ page }).analyze();
      const severe = results.violations.filter(
        (v) => v.impact === "serious" || v.impact === "critical"
      );
      expect(
        severe,
        `${label} had severe violations: ${JSON.stringify(
          severe.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.length }))
        )}`
      ).toEqual([]);
    };

    await checkCurrentView("Home");

    // Help
    await page.getByRole("button", { name: /Help|सहायता|मदत|உதவி|সহায়তা/i }).first().click();
    await checkCurrentView("Help");

    // Settings
    await page.getByRole("button", { name: /Settings|सेटिंग्स|सेटिंग्ज|அமைப்புகள்|সেটিংস/i }).first().click();
    await checkCurrentView("Settings");

    // Privacy and about
    await page
      .getByRole("button", { name: /Privacy and about|गोपनीयता और परिचय|गोपनीयता आणि माहिती|தனியுரிமை|গোপনীয়তা/i })
      .first()
      .click();
    await checkCurrentView("Privacy and about");
  });
});
