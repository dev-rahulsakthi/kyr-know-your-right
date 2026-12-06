import { chromium } from "@playwright/test";
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const PORT = 3099;
const BASE_URL = `http://127.0.0.1:${PORT}`;
const WIDTHS = [390, 768, 1024, 1440];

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

async function openNavAndClick(page, width, pattern) {
  if (width < 1024) {
    const menuBtn = page.getByRole("button", { name: /Open navigation|मेनू|नेव्हिगेशन|வழிசெலுத்தல்|নেভিগেশন/i }).first();
    if (await menuBtn.isVisible().catch(() => false)) {
      await menuBtn.click();
      await page.waitForTimeout(150);
    }
  }
  await page.getByRole("button", { name: pattern }).first().click();
  await page.waitForTimeout(300);
}

async function main() {
  const nextBin = path.join(process.cwd(), "node_modules", "next", "dist", "bin", "next");
  const server = spawn(
    process.execPath,
    [nextBin, "dev", "--port", String(PORT), "--hostname", "127.0.0.1"],
    { stdio: "pipe" }
  );

  try {
    const ready = await waitForServer(BASE_URL);
    if (!ready) {
      console.error("Server did not start in time.");
      process.exit(1);
    }

    const browser = await chromium.launch();
    const results = {};

    for (const width of WIDTHS) {
      const page = await browser.newPage({ viewport: { width, height: 900 } });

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
            districts: [
              { key: "MH/1", value: "1", label: "Pune", stateCode: "MH" },
              { key: "DL/1", value: "1", label: "New Delhi", stateCode: "DL" },
            ],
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
        const ndjson =
          JSON.stringify({
            type: "done",
            data: {
              results: cards,
              totalHits: 8,
              truncated: false,
              statusCounts: { pending: 8, disposed: 0 },
              elapsedMs: 10,
            },
          }) + "\n";
        await route.fulfill({
          status: 200,
          contentType: "application/x-ndjson",
          body: ndjson,
        });
      });

      await page.goto(BASE_URL, { waitUntil: "networkidle" });

      const langSel = page.locator("#composer-language-select");
      if (await langSel.isVisible().catch(() => false)) {
        await langSel.selectOption("en-IN");
        await page.waitForTimeout(150);
      }

      const measureSelects = async (scope) => {
        return page.evaluate((s) => {
          return Array.from(document.querySelectorAll("select")).map((el, idx) => {
            const r = el.getBoundingClientRect();
            return {
              scope: s,
              index: idx,
              id: el.id || null,
              ariaLabel: el.getAttribute("aria-label") || null,
              width: Math.round(r.width * 10) / 10,
              height: Math.round(r.height * 10) / 10,
              optionCount: el.options.length,
            };
          });
        }, scope);
      };

      const home = await measureSelects("home");

      await openNavAndClick(page, width, /Check my records/i);
      const recordsForm = await measureSelects("records-form");

      // Submit search to also measure results filters + rows per page
      await page.locator("#records-full-name").fill("Test User");
      await page.getByRole("radio", { name: /^My own name$/i }).check();
      await page.getByRole("button", { name: /Find my cases/i }).click();
      await page.waitForTimeout(400);
      const recordsResults = await measureSelects("records-results");

      await openNavAndClick(page, width, /Settings/i);
      const settings = await measureSelects("settings");

      results[String(width)] = { home, recordsForm, recordsResults, settings };
      await page.close();
    }

    await browser.close();
    const outPath = path.join(process.cwd(), "docs", "dropdown-sizes-before.json");
    fs.writeFileSync(outPath, JSON.stringify(results, null, 2), "utf8");
    console.log("Saved", outPath);
  } finally {
    server.kill();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
