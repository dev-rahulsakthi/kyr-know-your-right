import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

/** /api/lawyer is mocked: no live court lookups from the test. */
async function mockLawyerApi(page: Page) {
  await page.route("**/api/lawyer", async (route) => {
    const body = JSON.parse(route.request().postData() || "{}") as { action?: string };
    const reply =
      body.action === "place"
        ? {
            available: true,
            matches: [{ stateCode: "MH", districtCode: "25", label: "Pune" }],
            complexes: ["Pune, District and Sessions Court", "Pune, Civil and Criminal Court"],
          }
        : body.action === "advocates"
        ? {
            available: true,
            searched: true,
            advocates: [
              { name: "Seema Dubey", cases: 6 },
              { name: "Prasad Lokhande", cases: 4 },
            ],
            casesScanned: 100,
            topCourt: "Chief Judicial Magistrate, Pune",
            sinceYear: 2025,
          }
        : body.action === "case"
        ? {
            case: {
              cnr: "MHPU010045212024",
              court: "Chief Judicial Magistrate, Pune",
              caseType: "SCC",
              status: "Pending",
              isDisposed: false,
              nextHearing: "2027-01-15",
              petitionerAdvocates: ["Nilesh Joshi"],
              respondentAdvocates: [],
            },
          }
        : { available: true, complexes: [] };
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(reply) });
  });
}

test.describe("Find a lawyer", () => {
  test("situation → free lawyer check → own case → advocates → next step", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));
    await mockLawyerApi(page);
    await page.goto("/?tab=lawyer", { waitUntil: "domcontentloaded" });

    const panel = page.getByTestId("lawyer-panel");
    await expect(panel.getByRole("heading", { name: "Find a lawyer" })).toBeVisible();

    // Step 1: the problem and the district; the kind of case is worked out.
    await panel.locator("#lawyer-situation").fill("My cheque bounced and he will not pay me back");
    await panel.locator("#lawyer-place").fill("Pune");
    await panel.locator("#lawyer-place").blur();
    await expect(panel.getByText("Pune (MH)")).toBeVisible();
    await panel.getByRole("button", { name: "Continue" }).click();

    // Step 2: stops at the first "yes".
    await expect(panel.getByText(/a woman, or a child under 18/)).toBeVisible();
    await panel.getByRole("button", { name: "No", exact: true }).click();
    await expect(panel.getByText(/SC or ST/)).toBeVisible();
    await panel.getByRole("button", { name: "No", exact: true }).click();
    await panel.getByRole("button", { name: "Yes", exact: true }).click();
    await expect(panel.getByText("You can get a free lawyer.")).toBeVisible();
    await expect(panel.getByText(/usually at Pune, District and Sessions Court/)).toBeVisible();
    await expect(panel.locator('a[href="tel:15100"]').first()).toBeVisible();
    await expect(panel.locator('a[href="tel:14454"]').first()).toBeVisible();

    // Step 3: the lawyers on the user's own case; no advocate on one side → legal aid.
    await panel.getByRole("button", { name: "Next", exact: true }).click();
    await panel.locator("#lawyer-cnr").fill("MHPU010045212024");
    await panel.getByRole("button", { name: "Look up" }).click();
    await expect(panel.getByText("Nilesh Joshi")).toBeVisible();
    await expect(panel.getByText(/If your side has no advocate listed/)).toBeVisible();

    // Step 4: facts from court records, never a ranking.
    await panel.getByRole("button", { name: "Next", exact: true }).click();
    await expect(panel.getByText(/recent Cheque bounce cases/)).toBeVisible();
    await panel.getByRole("button", { name: "Show advocates" }).click();
    await expect(panel.getByText("Seema Dubey")).toBeVisible();
    await expect(panel.getByText("Appeared in 6 similar cases")).toBeVisible();
    await expect(panel.getByText(/does not recommend or endorse any advocate/)).toBeVisible();
    await expect(panel.getByText(/\b(best|top-rated|recommended lawyer)\b/i)).toHaveCount(0);

    // Step 5: the checklist, including the next hearing from the case.
    await panel.getByRole("button", { name: "Next", exact: true }).click();
    await expect(panel.getByText(/Note the next hearing date/)).toBeVisible();

    expect(errors).toEqual([]);
  });

  test("custody in the story shows the urgent banner and counts as eligible", async ({ page }) => {
    await mockLawyerApi(page);
    await page.goto("/?tab=lawyer", { waitUntil: "domcontentloaded" });
    const panel = page.getByTestId("lawyer-panel");
    await panel.locator("#lawyer-situation").fill("The police took my son last night and will not say where he is");
    await panel.getByRole("button", { name: "Continue" }).click();
    await expect(panel.getByRole("alert").filter({ hasText: "held by the police" })).toBeVisible();
    // Custody already answers "yes": no questions, straight to the result.
    await expect(panel.getByText("You can get a free lawyer.")).toBeVisible();
    await expect(panel.getByRole("button", { name: "No", exact: true })).toHaveCount(0);
  });

  test("\"I need a free lawyer\" in chat opens this screen", async ({ page }) => {
    let chatCalled = false;
    await page.route("**/api/chat", async (route) => {
      chatCalled = true;
      await route.fulfill({ status: 200, contentType: "application/json", body: '{"reply":"x","sources":[]}' });
    });
    await mockLawyerApi(page);
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    const input = page.locator("#kyr-composer");
    await input.fill("I need a free lawyer for a family matter in Pune");
    await input.press("Enter");
    const panel = page.getByTestId("lawyer-panel");
    await expect(panel).toBeVisible();
    await expect(panel.getByText(/a woman, or a child under 18/)).toBeVisible();
    expect(chatCalled).toBe(false);
  });

  test("no serious axe violations on the steps", async ({ page }) => {
    await mockLawyerApi(page);
    await page.goto("/?tab=lawyer", { waitUntil: "domcontentloaded" });
    const panel = page.getByTestId("lawyer-panel");
    const check = async (label: string) => {
      const results = await new AxeBuilder({ page }).include('[data-testid="lawyer-panel"]').analyze();
      const severe = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
      expect(severe, `${label}: ${JSON.stringify(severe.map((v) => v.id))}`).toEqual([]);
    };
    await check("situation");
    await panel.locator("#lawyer-situation").fill("Cheque bounce case");
    await panel.locator("#lawyer-place").fill("Pune");
    await panel.getByRole("button", { name: "Continue" }).click();
    await check("legal aid question");
    await panel.getByRole("button", { name: "Yes", exact: true }).click();
    await check("legal aid result");
    await panel.getByRole("button", { name: "Next", exact: true }).click();
    await panel.getByRole("button", { name: "Next", exact: true }).click();
    await panel.getByRole("button", { name: "Show advocates" }).click();
    await expect(panel.getByText("Seema Dubey")).toBeVisible();
    await check("advocates");
  });

  for (const lang of ["ta-IN", "hi-IN", "bn-IN", "mr-IN"] as const) {
    test(`no horizontal overflow at 320px in ${lang}`, async ({ page }) => {
      await mockLawyerApi(page);
      await page.setViewportSize({ width: 320, height: 568 });
      await page.goto(`/?tab=lawyer&lang=${lang}`);
      await page.waitForLoadState("networkidle");
      const panel = page.getByTestId("lawyer-panel");
      await expect(panel).toBeVisible();
      await panel.locator("#lawyer-situation").fill("cheque bounce");
      await panel.locator("#lawyer-place").fill("Pune");
      await panel.locator("#lawyer-place").blur();
      await panel.locator("button[aria-pressed]").filter({ hasText: /./ }).nth(6).click();
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, "step 1").toBeLessThanOrEqual(1);
      await panel.locator("button.btn-primary").last().click();
      const overflow2 = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow2, "step 2").toBeLessThanOrEqual(1);
    });
  }
});
