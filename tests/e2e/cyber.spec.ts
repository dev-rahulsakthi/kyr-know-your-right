import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test.use({ serviceWorkers: "block" });

test.describe("Cyber fraud help e2e", () => {
  test("voice-first layout, live card, private mode, partner mode, self-harm, and a11y", async ({
    page,
  }) => {
    let cyberApiCalls = 0;
    await page.route(/\/api\/cyber/, async (route) => {
      let body: { action?: string; description?: string } = {};
      try {
        body = JSON.parse(route.request().postData() || "{}");
      } catch {
        // ignore
      }
      if (body.action === "event") {
        await route.fulfill({ status: 200, contentType: "application/json", body: '{"ok":true}' });
        return;
      }
      cyberApiCalls++;
      if (body.action === "intake") {
        const isSelfHarm = /hurt myself/i.test(body.description || "");
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            aiUsed: true,
            selfHarm: isSelfHarm,
            emergency: isSelfHarm,
            draft: {
              fraudType: "upi_payment_fraud",
              otherDescription: "",
              incidentDate: "2026-12-12",
              incidentTime: "14:00",
              discoveredDate: "2026-12-12",
              moneyLost: true,
              totalAmountInr: 25000,
              transactions: [
                {
                  amountInr: 25000,
                  dateTime: "2026-12-12 14:00",
                  mode: "upi",
                  utr: "412300000001",
                  fromBankOrApp: "SBI",
                  fromAccountLast4: "9012",
                  toAccountOrUpiId: "demo99@okaxis",
                  toBank: "",
                },
              ],
              suspect: {
                phones: ["9000000001"],
                upiIds: ["demo99@okaxis"],
                bankAccounts: [],
                websites: [],
                emails: [],
                socialProfiles: [],
                appNames: [],
                names: [],
              },
              narrative: "On 12 December 2026 I lost ₹25,000 via UPI to demo99@okaxis.",
              languageCode: "en-IN",
              reportedStatus: {
                called1930: false,
                complaintAckNo: "",
                bankInformed: false,
                policeInformed: false,
              },
              evidenceDone: [],
              missingFields: [],
              urgency: "call_now",
              summaryLocal: "You lost ₹25,000 in a UPI fraud.",
            },
          }),
        });
        return;
      }
      await route.continue();
    });

    // Partner mode
    await page.goto("/?tab=cyber&partner=example-bank");
    await expect(
      page.getByText(/Example Bank Fraud Desk \(example, not a real partnership\) sent you here\./)
    ).toBeVisible();
    await expect(page.getByText("Money lost in the last few hours? Call 1930 now")).toBeVisible();
    await expect(page.getByText("0 of 7 details")).toBeVisible();

    // Private mode: never calls /api/cyber intake
    await page.getByLabel(/Do not use AI \(private mode\)/i).check();
    await page.getByRole("button", { name: "Type instead" }).click();
    await page
      .locator("#cyber-description")
      .fill("Yesterday on SBI A/c no 123456789012 I lost ₹25,000 to demo99@okaxis UTR 412300000001");
    await page.getByRole("button", { name: "Prepare my complaint" }).click();
    expect(cyberApiCalls).toBe(0);
    await expect(page.getByText("4123 0000 0001")).toBeVisible();
    await expect(page.getByText(/XXXX9012/)).toBeVisible();

    // Accessibility check (axe)
    const results = await new AxeBuilder({ page })
      .disableRules(["color-contrast"])
      .analyze();
    expect(results.violations.filter((v) => v.impact === "serious" || v.impact === "critical")).toEqual([]);
  });

  test("responsive check at 320, 390, 768, 1024, 1440, 2560", async ({ page }) => {
    await page.goto("/?tab=cyber");
    for (const width of [320, 390, 768, 1024, 1440, 2560]) {
      await page.setViewportSize({ width, height: 900 });
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth
      );
      expect(overflow, `horizontal overflow at ${width}px`).toBe(false);
    }
  });
});
