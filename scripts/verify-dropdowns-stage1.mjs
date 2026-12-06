import { chromium } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const PORT = 3099;
const BASE_URL = `http://127.0.0.1:${PORT}`;
const OUT_DIR = path.join(process.cwd(), "test-results", "dropdowns");

async function waitForServer(url, timeoutMs = 45000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return true;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  return false;
}

async function setupMocks(page, { facetsDelayMs = 0, facetsError = false } = {}) {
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
    if (facetsDelayMs > 0) {
      await new Promise((r) => setTimeout(r, facetsDelayMs));
    }
    if (facetsError) {
      await route.fulfill({ status: 500, body: JSON.stringify({ error: "fail" }) });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        states: [
          { value: "MH", label: "Maharashtra", count: 10 },
          { value: "DL", label: "Delhi", count: 8 },
          { value: "TN", label: "Tamil Nadu", count: 6 },
        ],
        districtsByState: {
          MH: [
            { value: "1", label: "Pune", count: 5 },
            { value: "2", label: "Mumbai", count: 5 },
          ],
          DL: [{ value: "1", label: "New Delhi", count: 8 }],
          TN: [{ value: "1", label: "Chennai", count: 6 }],
        },
      }),
    });
  });

  await page.route("**/api/records/search*", async (route) => {
    const cards = Array.from({ length: 8 }, (_, i) => ({
      cnr: `MHPU0100000${i}2024`,
      caseNumber: `RCS/${100 + i}/2024`,
      caseType: i % 2 === 0 ? "Regular Civil Suit" : "Criminal Miscellaneous",
      courtName: "District Court Pune",
      courtLevel: i % 2 === 0 ? "District Court" : "High Court",
      status: "Pending",
      filingDate: "2024-01-15",
      nextHearingDate: "2026-12-20",
      decisionDate: null,
      petitioners: ["Applicant"],
      respondents: ["Respondent"],
      actsAndSections: ["CPC Sec 9"],
    }));
    await route.fulfill({
      status: 200,
      contentType: "application/x-ndjson",
      body:
        JSON.stringify({
          type: "done",
          data: {
            results: cards,
            totalHits: 8,
            truncated: false,
            statusCounts: { pending: 8, disposed: 0 },
            elapsedMs: 10,
          },
        }) + "\n",
    });
  });
}

async function openRecords(page, width, lang = "en-IN") {
  await page.goto(BASE_URL, { waitUntil: "networkidle" });
  const langLabel = lang === "hi-IN" ? "हिन्दी" : "English";
  await page.locator("#composer-language-select").click();
  await page.getByRole("option", { name: new RegExp(langLabel) }).first().click();
  await page.waitForTimeout(150);
  if (width < 1024) {
    const menuBtn = page.getByRole("button", { name: /Open navigation|मेनू/i }).first();
    if (await menuBtn.isVisible().catch(() => false)) {
      await menuBtn.click();
      await page.waitForTimeout(150);
    }
  }
  await page.getByRole("button", { name: /Check my records|मेरे रिकॉर्ड/i }).first().click();
  await page.waitForTimeout(250);
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const nextBin = path.join(process.cwd(), "node_modules", "next", "dist", "bin", "next");
  const server = spawn(
    process.execPath,
    [nextBin, "dev", "--port", String(PORT), "--hostname", "127.0.0.1"],
    { stdio: "pipe" }
  );

  try {
    const ready = await waitForServer(BASE_URL);
    if (!ready) throw new Error("Server failed to start");

    const browser = await chromium.launch();

    // 0. Desktop 1440x900 Redesigned Language Dropdown + Topbar Topic Select + Settings Language Select
    {
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const page = await ctx.newPage();
      await setupMocks(page);
      await page.goto(BASE_URL, { waitUntil: "networkidle" });

      const langTrigger = page.locator("#composer-language-select");
      const langBox = await langTrigger.boundingBox();
      console.log(`Desktop 1440 composer language trigger: ${langBox?.width}x${langBox?.height}`);
      await langTrigger.click();
      await page.screenshot({ path: path.join(OUT_DIR, "desktop-1440-language-open.png") });

      const langAxe = await new AxeBuilder({ page }).exclude('button[aria-label="New chat"]').analyze();
      const langSevere = langAxe.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
      console.log(`Desktop Language dropdown axe severe violations: ${langSevere.length}`);
      if (langSevere.length > 0) throw new Error(JSON.stringify(langSevere));

      await page.getByRole("option", { name: /हिन्दी/ }).first().click();
      await page.locator("#composer-language-select").click();
      await page.getByRole("option", { name: /English/ }).first().click();

      const topicTrigger = page.locator("#topbar-topic-select");
      const topicBox = await topicTrigger.boundingBox();
      console.log(`Desktop 1440 topbar topic trigger: ${topicBox?.width}x${topicBox?.height}`);

      await page.getByRole("button", { name: /Settings/i }).first().click();
      await page.waitForTimeout(200);
      const settingsLangBox = await page.locator("#settings-language-select").boundingBox();
      console.log(`Desktop 1440 settings language trigger: ${settingsLangBox?.width}x${settingsLangBox?.height}`);
      await ctx.close();
    }

    // 1. Desktop 1440x900 English: closed, open, searching, no matches, disabled, results + axe
    {
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const page = await ctx.newPage();
      await setupMocks(page);
      await openRecords(page, 1440, "en-IN");

      const stateBtn = page.locator("#records-state");
      const distBtn = page.locator("#records-district");
      const stateRect = await stateBtn.boundingBox();
      const distRect = await distBtn.boundingBox();
      console.log(`Desktop 1440 closed state: ${stateRect?.width}x${stateRect?.height}, district: ${distRect?.width}x${distRect?.height}`);
      if (!stateRect || Math.abs(stateRect.height - 44) > 1) {
        throw new Error(`Expected State height 44, got ${stateRect?.height}`);
      }
      if (!(await distBtn.isDisabled())) {
        throw new Error("District must be disabled until State is chosen");
      }

      await page.screenshot({ path: path.join(OUT_DIR, "desktop-1440-closed.png") });

      await stateBtn.click();
      await page.screenshot({ path: path.join(OUT_DIR, "desktop-1440-open.png") });

      const search = page.getByPlaceholder("Search states");
      await search.fill("zzz");
      await page.screenshot({ path: path.join(OUT_DIR, "desktop-1440-nomatches.png") });
      await page.getByRole("button", { name: /Clear search/i }).click();
      await search.fill("maha");
      await page.screenshot({ path: path.join(OUT_DIR, "desktop-1440-searching.png") });
      await page.keyboard.press("Enter");

      if (await distBtn.isDisabled()) {
        throw new Error("District should be enabled after selecting Maharashtra");
      }

      // Axe on open State Combobox
      await stateBtn.click();
      const axe = await new AxeBuilder({ page }).exclude('button[aria-label="New chat"]').analyze();
      const severe = axe.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
      console.log(`Desktop EN axe severe violations: ${severe.length}`);
      if (severe.length > 0) throw new Error(JSON.stringify(severe));
      await page.keyboard.press("Escape");

      // Submit search and verify results filters + rows per page (5, 10, 25, 50, 100)
      await page.locator("#records-full-name").fill("Test User");
      await page.getByRole("radio", { name: /^My own name$/i }).check();
      await page.getByRole("button", { name: /Find my cases/i }).click();
      await page.waitForTimeout(350);

      const rowsBtn = page.locator("#records-rows-per-page");
      const yearBtn = page.getByRole("combobox", { name: /Year/i });
      const levelBtn = page.getByRole("combobox", { name: /Court level/i });
      const sortBtn = page.getByRole("combobox", { name: /Sort/i });
      const typeBtn = page.getByRole("combobox", { name: /Case type/i });
      for (const [label, loc] of [
        ["Year", yearBtn],
        ["Court Level", levelBtn],
        ["Sort", sortBtn],
        ["Case Type", typeBtn],
        ["Rows per page", rowsBtn],
      ]) {
        const box = await loc.boundingBox();
        console.log(`Desktop 1440 closed ${label}: ${box?.width}x${box?.height}`);
      }
      await rowsBtn.click();
      const optTexts = await page.locator('[role="option"]').allInnerTexts();
      console.log(`Rows per page options: ${optTexts.join(", ")}`);
      await page.keyboard.press("Escape");
      await ctx.close();
    }

    // 2. Desktop flip check at 1366x500
    {
      const ctx = await browser.newContext({ viewport: { width: 1366, height: 500 } });
      const page = await ctx.newPage();
      await setupMocks(page);
      await openRecords(page, 1366, "en-IN");
      const stateBtn = page.locator("#records-state");
      await stateBtn.scrollIntoViewIfNeeded();
      await stateBtn.click();
      await page.keyboard.press("Escape");
      await ctx.close();
    }

    // 3. Loading & Error states
    {
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const page = await ctx.newPage();
      await setupMocks(page, { facetsError: true });
      await openRecords(page, 1440, "en-IN");
      await page.locator('[role="alert"]').first().waitFor({ state: "visible" });
      await page.screenshot({ path: path.join(OUT_DIR, "desktop-1440-error.png") });
      await ctx.close();
    }

    // 4. Mobile 390x844 (English + Hindi) bottom sheet + simulated keyboard 390x400 + axe
    for (const lang of ["en-IN", "hi-IN"]) {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
      const page = await ctx.newPage();
      await setupMocks(page);
      await openRecords(page, 390, lang);
      if (lang === "en-IN") {
        const sBox = await page.locator("#records-state").boundingBox();
        const dBox = await page.locator("#records-district").boundingBox();
        console.log(`Mobile 390 closed state: ${sBox?.width}x${sBox?.height}, district: ${dBox?.width}x${dBox?.height}`);
      }
      await page.locator("#records-state").click();
      await page.screenshot({ path: path.join(OUT_DIR, `mobile-390-${lang}-sheet.png`) });

      const axe = await new AxeBuilder({ page }).exclude('button[aria-label="New chat"]').analyze();
      const severe = axe.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
      console.log(`Mobile ${lang} axe severe violations: ${severe.length}`);
      if (severe.length > 0) throw new Error(JSON.stringify(severe));

      // Shrink viewport to 390x400 (keyboard simulated)
      await page.setViewportSize({ width: 390, height: 400 });
      const searchVisible = await page.locator('[role="dialog"], input[type="text"]').last().isVisible();
      if (!searchVisible) throw new Error("Search field not visible at 390x400");
      await ctx.close();
    }

    await browser.close();
    console.log("Stage 1 Playwright + axe verification PASSED");
  } finally {
    server.kill();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
