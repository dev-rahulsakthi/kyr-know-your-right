import { test, expect } from "@playwright/test";

test("Add next hearing to calendar button appears only when a future next_hearing exists", async ({
  page,
}) => {
  await page.route("**/api/health", async (route) => {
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

  // Case 1: future hearing date -> button visible
  await page.route("**/api/case*", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        case: {
          cnr: "TEST010000012026",
          court: "District Court, Demo",
          case_type: "Civil Suit",
          status: "PENDING",
          stage: "Appearance",
          next_hearing: "2028-06-15",
          raw_next_hearing_date: "2028-06-15",
          is_disposed: false,
          last_hearing: "2026-12-01",
          petitioners: ["Demo Petitioner"],
          respondents: ["Demo Respondent"],
          acts_and_sections: "CPC",
          provisions: [],
          last_order: "Notice issued",
          recent_hearings: [],
        },
      }),
    });
  });

  await page.goto("/");
  await page.getByRole("button", { name: /Case status|केस स्थिति|खटल्याची स्थिती|வழக்கு நிலை|মামলার অবস্থা/i }).first().click();

  const cnrInput = page.locator("input[placeholder*='CNR'], input[maxlength='16']").first();
  await cnrInput.fill("TEST010000012026");
  const consentCheckbox = page.locator("input[type='checkbox']").first();
  await consentCheckbox.check();
  await page.locator('button[type="submit"]').first().click();

  const addBtn = page.getByRole("button", {
    name: /Add next hearing to calendar|अगली सुनवाई कैलेंडर में जोड़ें/i,
  });
  await expect(addBtn).toBeVisible();

  // Intercept external Google Calendar navigation so headless Chromium keeps the exact URL
  await page.context().route("https://calendar.google.com/**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "text/html",
      body: "<title>Mock Google Calendar</title>",
    });
  });

  // Clicking the main button on desktop Chromium opens Google Calendar popup with all-day dates
  const popupPromise = page.waitForEvent("popup");
  await addBtn.click();
  const popup = await popupPromise;
  const popupUrl = popup.url();
  expect(popupUrl).toMatch(
    /^https:\/\/calendar\.google\.com\/calendar\/render\?action=TEMPLATE/
  );
  expect(popupUrl).toMatch(/dates=20280615%2F20280616/);
  await popup.close();

  // Case 2: disposed / no next hearing date -> button hidden
  await page.route("**/api/case*", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        case: {
          cnr: "TEST010000022026",
          court: "District Court, Demo",
          case_type: "Civil Suit",
          status: "DISPOSED",
          stage: "Disposed",
          next_hearing: "",
          raw_next_hearing_date: "",
          is_disposed: true,
          last_hearing: "2025-01-10",
          petitioners: ["Demo Petitioner"],
          respondents: ["Demo Respondent"],
          acts_and_sections: "CPC",
          provisions: [],
          last_order: "Disposed",
          recent_hearings: [],
        },
      }),
    });
  });

  await cnrInput.fill("TEST010000022026");
  await page.locator('button[type="submit"]').first().click();
  await expect(addBtn).toBeHidden();
});
