import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test.use({ serviceWorkers: "block" });

test.describe("Merged Cyber fraud flow inside New chat", () => {
  test("no Cyber fraud sidebar item, /cyber-fraud redirects, and guided fraud flow in chat", async ({
    page,
  }) => {
    await page.goto("/");

    // No separate "Cyber fraud help" menu item anywhere
    await expect(page.getByRole("button", { name: "Cyber fraud help" })).toHaveCount(0);
    await expect(page.getByTestId("new-chat-starter-chips")).toHaveCount(0);

    // Start a cyber fraud flow directly inside New chat
    const input = page.getByRole("textbox").first();
    await input.fill(
      "Today in the last few hours someone called from fake SBI KYC and I lost Rs 25,000 to demo99@okaxis UTR 412300000001"
    );
    await input.press("Enter");

    // Urgency 1930 card appears inside the chat
    await expect(page.getByTestId("cyber-chat-urgency")).toBeVisible();

    // Progress line + What I've captured button
    await expect(page.getByText("5 of 6 answered")).toBeVisible();
    await page.getByRole("button", { name: "What I've captured" }).click();
    await expect(page.getByText("Answered").first()).toBeVisible();

    // Remaining question (callerAction) is asked inside the chat
    const qCard = page.getByTestId("cyber-chat-question");
    await expect(qCard).toContainText(/What did the caller ask you to do/i);
    await qCard.getByRole("button", { name: "Share OTP" }).click();

    // Summary & personalised checklist appear inside the chat
    const summary = page.getByTestId("cyber-chat-summary");
    await expect(summary).toBeVisible();
    await expect(summary).toContainText(/Your next steps in order/i);
    await expect(summary).toContainText(
      /Submit this yourself on cybercrime\.gov\.in or call 1930/i
    );

    // Accessibility check (axe)
    const results = await new AxeBuilder({ page })
      .disableRules(["color-contrast"])
      .analyze();
    expect(results.violations.filter((v) => v.impact === "serious" || v.impact === "critical")).toEqual([]);
  });

  test("/cyber-fraud redirects to New chat", async ({ page }) => {
    await page.goto("/cyber-fraud");
    await expect(page.getByRole("textbox").first()).toBeVisible();
  });

  test("responsive check at 320, 390, 768, 1024, 1440, 2560", async ({ page }) => {
    await page.goto("/");
    for (const width of [320, 390, 768, 1024, 1440, 2560]) {
      await page.setViewportSize({ width, height: 900 });
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth
      );
      expect(overflow, `horizontal overflow at ${width}px`).toBe(false);
    }
  });
});
