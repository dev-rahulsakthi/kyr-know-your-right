import { expect, test } from "@playwright/test";

const VIEWPORT_HEIGHTS = [600, 768, 900, 1200];

test.describe("App shell layout & Check my records", () => {
  for (const height of VIEWPORT_HEIGHTS) {
    test(`desktop layout at 1280x${height} has no white strip or horizontal overflow`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1280, height });
      await page.goto("http://localhost:3000/?lang=en-IN");

      const metrics = await page.evaluate(() => {
        const docEl = document.documentElement;
        const bodyBg = getComputedStyle(document.body).backgroundColor;
        return {
          scrollWidth: docEl.scrollWidth,
          clientWidth: docEl.clientWidth,
          bodyHeight: document.body.getBoundingClientRect().height,
          innerHeight: window.innerHeight,
          bodyBg,
        };
      });

      expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth);
      expect(metrics.bodyHeight).toBeGreaterThanOrEqual(metrics.innerHeight - 1);
      expect(metrics.bodyBg).toBe("rgb(250, 250, 249)");
    });
  }

  test("mobile layout at 390x844 has no horizontal overflow", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("http://localhost:3000/?lang=en-IN");

    const metrics = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));
    expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth);
  });

  test("Check my records UI: facets, results, empty state, and error retry", async ({
    page,
  }) => {
    await page.route("**/api/records/facets", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          states: [{ value: "MH", label: "Maharashtra" }],
          districtsByState: {
            MH: [{ value: "25", label: "Pune", key: "MH/25" }],
          },
        }),
      });
    });

    let searchMode: "success" | "empty" | "error" = "success";
    let searchCalls = 0;
    let caseDetailCalls = 0;
    let chatCalls = 0;
    await page.route("**/api/chat", async (route) => {
      chatCalls += 1;
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          reply:
            "What this case is\nA regular first appeal.\n\nWhere it stands now\nArguments stage.\n\nWhat usually happens at this stage\nLawyers present points.\n\nDates to keep in mind\nNext hearing on 20 Dec 2026.\n\nWhere to get help\nCall NALSA 15100.",
          isFallback: true,
        }),
      });
    });

    await page.route("**/api/records/search", async (route) => {
      searchCalls += 1;
      if (searchMode === "error") {
        await route.fulfill({
          status: 504,
          contentType: "application/json",
          body: JSON.stringify({
            error: "The court records service took too long to respond.",
            errorType: "UPSTREAM_TIMEOUT",
            status: 504,
            upstreamCode: "TIMEOUT",
            elapsedMs: 45000,
          }),
        });
        return;
      }
      if (searchMode === "empty") {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            results: [],
            totalHits: 0,
            truncated: false,
            statusCounts: { pending: 0, disposed: 0 },
          }),
        });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          results: [
            {
              cnr: "MHPU010045212024",
              caseNumber: "RFA 123/2024",
              petitioners: Array.from(
                { length: 45 },
                (_, i) => `Ramesh Kumar Party ${i + 1}`
              ),
              respondents: ["State of Maharashtra"],
              courtName: "District Court Pune",
              courtLevel: "District Court",
              caseType: "Regular First Appeal",
              status: "Pending",
              filingDate: "2024-01-15",
              filingYear: "2024",
              nextHearingDate: "2026-12-20",
              decisionDate: "",
              actsAndSections: "CPC Section 9",
              matchedAs: null,
            },
          ],
          totalHits: 1,
          truncated: false,
          statusCounts: { pending: 1, disposed: 0 },
        }),
      });
    });

    await page.route("**/api/case?*", async (route) => {
      caseDetailCalls += 1;
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          case: {
            cnr: "MHPU010045212024",
            court: "District Court Pune",
            case_type: "Regular First Appeal",
            status: "Pending",
            stage: "Arguments",
            next_hearing: "2026-12-20",
            is_disposed: false,
            last_hearing: "2026-11-01",
            petitioners: ["Ramesh Kumar"],
            respondents: ["State of Maharashtra"],
            petitioner_advocates: ["Adv. S. Deshmukh"],
            respondent_advocates: ["Public Prosecutor"],
            judges: ["Hon. A. B. Sharma"],
            fir_details: {
              policeStation: "Shivajinagar PS",
              firNumber: "456",
              year: "2026",
            },
            acts_and_sections: "CPC Section 9",
            provisions: [],
            orders: [
              {
                date: "2026-11-01",
                description: "Notice issued to respondent",
                kind: "Interim",
              },
            ],
            last_order: "Notice issued to respondent",
            recent_hearings: [
              {
                business: "2026-11-01",
                purpose: "Arguments",
                date: "2026-12-20",
              },
            ],
          },
        }),
      });
    });

    await page.goto("http://localhost:3000/?lang=en-IN");
    await page.getByRole("button", { name: "Check my records" }).first().click();

    await expect(page.locator("#records-state")).toBeVisible();
    await page.locator("#records-state").selectOption("MH");
    await expect(page.locator("#records-district option")).toHaveCount(2);

    await page.locator("#records-full-name").fill("Ramesh Kumar");
    await page.getByLabel(/searching my own name/i).check();
    await page.getByRole("button", { name: "Find my cases" }).click();

    await expect(page.getByRole("tab", { name: /All \(1\)/i })).toBeVisible();
    await expect(page.getByText("MHPU010045212024")).toBeVisible();
    await expect(page.getByText("Showing 1-1 of 1")).toBeVisible();
    await expect(page.getByLabel("Rows per page")).toHaveValue("5");

    // Hide names toggle disables Copy and CSV export
    await page.getByRole("switch", { name: "Hide names" }).click();
    await expect(page.getByText("Names hidden")).toBeVisible();
    await expect(
      page.getByRole("button", { name: /Download list \(CSV\)/i })
    ).toBeDisabled();
    await page.getByRole("switch", { name: "Hide names" }).click();

    // Check widths 390..1440: no horizontal overflow and table toggle hidden below 900px
    for (const width of [390, 768, 899, 900, 1024, 1366, 1440]) {
      await page.setViewportSize({ width, height: 844 });
      if (width >= 900) {
        await page.getByRole("button", { name: "Table" }).click();
      }
      const layoutMetrics = await page.evaluate(() => {
        const selects = Array.from(document.querySelectorAll("select"));
        const truncated = selects.some((s) => s.scrollWidth > s.clientWidth + 2);
        const docEl = document.documentElement;
        return {
          truncated,
          overflowX: docEl.scrollWidth > docEl.clientWidth,
        };
      });
      expect(layoutMetrics.truncated).toBe(false);
      expect(layoutMetrics.overflowX).toBe(false);
    }
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.getByRole("button", { name: "Cards" }).click();

    // Open Full details -> opens "Case details" chat with card only and ZERO AI calls
    const prevChatCalls = chatCalls;
    await page.getByRole("button", { name: "Full details" }).first().click();
    await expect(
      page.getByRole("button", { name: "Back to results" })
    ).toBeVisible();
    await expect(page.getByText("Case details").first()).toBeVisible();
    expect(chatCalls).toBe(prevChatCalls);
    // Exactly one "Explain this case" button, and none inside the card footer
    await expect(
      page.getByRole("button", { name: "Explain this case" })
    ).toHaveCount(1);
    await expect(
      page
        .locator('section[aria-label="Case details card"]')
        .getByRole("button", { name: "Explain this case" })
    ).toHaveCount(0);
    await expect(page.getByText(/Purpose: Arguments/i)).toBeVisible();
    await expect(page.getByText("People")).toBeVisible();
    await expect(page.getByText("FIR details")).toBeVisible();
    await expect(page.getByText("Orders")).toBeVisible();
    await expect(page.getByText("Hearing history")).toBeVisible();
    const externalLinksCount = await page.locator("main a[href^='http']").count();
    expect(externalLinksCount).toBe(0);

    // Clicking "Explain this case" sends 1 AI call, adds right-aligned user bubble, renames to "Case explanation", hides Explain button
    await page.getByRole("button", { name: "Explain this case" }).click();
    expect(chatCalls).toBe(prevChatCalls + 1);
    await expect(page.getByText("Case explanation").first()).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Explain this case" })
    ).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "Regenerate" })
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "What does this stage mean?" })
    ).toBeVisible();

    // Follow-up chip sends user bubble, removes that chip from row, and collapses case card into sticky summary bar
    await page
      .getByRole("button", { name: "What does this stage mean?" })
      .click();
    await expect(
      page.getByRole("button", { name: "What does this stage mean?" })
    ).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "When is the next date?" })
    ).toBeVisible();
    const expandBtn = page.getByRole("button", { name: /Expand/i });
    await expect(expandBtn).toBeVisible();
    await expandBtn.focus();
    await page.keyboard.press("Enter");
    await expect(
      page.getByRole("button", { name: /Collapse/i })
    ).toBeVisible();

    // Back to results restores list with zero new search calls
    const prevSearchCalls = searchCalls;
    const prevDetailCalls = caseDetailCalls;
    await page.getByRole("button", { name: "Back to results" }).click();
    await expect(page.getByText("MHPU010045212024")).toBeVisible();
    expect(searchCalls).toBe(prevSearchCalls);

    // Clicking Explain this case from result card reuses cached Case Detail and sends 1 AI call
    const chatBeforeExplain = chatCalls;
    await page.getByRole("button", { name: "Explain this case" }).first().click();
    await expect(
      page.getByRole("button", { name: "Back to results" })
    ).toBeVisible();
    await expect(page.getByText("Case explanation").first()).toBeVisible();
    expect(caseDetailCalls).toBe(prevDetailCalls);
    expect(chatCalls).toBe(chatBeforeExplain + 1);
    await page.getByRole("button", { name: "Back to results" }).click();

    searchMode = "empty";
    await page.getByRole("button", { name: "Find my cases" }).click();
    await expect(page.getByText(/No matches found/i).first()).toBeVisible();

    searchMode = "error";
    await page.getByRole("button", { name: "Find my cases" }).click();
    await expect(
      page.getByText(/court records service took too long/i)
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "Retry" })).toBeVisible();
  });

  test("pseudo-locale ?lang=xx wraps visible UI strings and 5-language layout has no horizontal overflow", async ({
    page,
  }) => {
    await page.goto("http://localhost:3000/?lang=xx");
    await expect(page.getByRole("heading").first()).toContainText("[[");
    await expect(page.getByRole("button", { name: /\[\[/ }).first()).toBeVisible();

    for (const lang of ["en-IN", "hi-IN", "mr-IN", "ta-IN", "bn-IN"]) {
      await page.goto(`http://localhost:3000/?lang=${lang}`);
      const expectedShort = lang.split("-")[0];
      await expect(page.locator("html")).toHaveAttribute("lang", expectedShort);
      for (const width of [390, 768, 1440]) {
        await page.setViewportSize({ width, height: 844 });
        const overflowX = await page.evaluate(
          () => document.documentElement.scrollWidth > document.documentElement.clientWidth
        );
        expect(overflowX).toBe(false);
      }
    }
  });
});
