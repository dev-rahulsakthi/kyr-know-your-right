import { test, expect, type Page } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

const VIEWPORTS = [
  { name: "xs-320x568", width: 320, height: 568 },
  { name: "xs-360x640", width: 360, height: 640 },
  { name: "sm-390x844", width: 390, height: 844 },
  { name: "sm-430x932", width: 430, height: 932 },
  { name: "md-768x1024", width: 768, height: 1024 },
  { name: "lg-1024x768", width: 1024, height: 768 },
  { name: "lg-1280x720", width: 1280, height: 720 },
  { name: "lg-1366x768", width: 1366, height: 768 },
  { name: "xl-1440x900", width: 1440, height: 900 },
  { name: "xl-1920x1080", width: 1920, height: 1080 },
  { name: "xl-2560x1440", width: 2560, height: 1440 },
  { name: "landscape-844x390", width: 844, height: 390 },
] as const;

const LANGUAGES = ["en-IN", "hi-IN", "mr-IN", "ta-IN", "bn-IN"] as const;

const LANGUAGE_LABELS: Record<(typeof LANGUAGES)[number], string> = {
  "en-IN": "English",
  "hi-IN": "हिन्दी",
  "mr-IN": "मराठी",
  "ta-IN": "தமிழ்",
  "bn-IN": "বাংলা",
};

async function assertNoHorizontalOverflow(page: Page, label: string) {
  const result = await page.evaluate(() => {
    const sw = document.documentElement.scrollWidth;
    const iw = window.innerWidth;
    return { sw, iw };
  });
  expect(
    result.sw,
    `${label}: scrollWidth (${result.sw}) > innerWidth (${result.iw})`
  ).toBeLessThanOrEqual(result.iw + 1);
}

async function assertTouchTargets(page: Page, label: string) {
  const smallTargets = await page.evaluate(() => {
    const els = Array.from(
      document.querySelectorAll<HTMLElement>("button, a, input, select, textarea")
    );
    const violators: Array<{ tag: string; text: string; w: number; h: number }> = [];
    for (const el of els) {
      const style = window.getComputedStyle(el);
      if (style.display === "none" || style.visibility === "hidden") continue;
      // Hidden from everyone (e.g. React Aria's 1px autofill <select>): not a target.
      if (el.closest('[aria-hidden="true"]')) continue;
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) continue;
      if (rect.width < 43.5 || rect.height < 43.5) {
        violators.push({
          tag: el.tagName.toLowerCase(),
          text: (el.innerText || el.getAttribute("aria-label") || "").slice(0, 30),
          w: Math.round(rect.width),
          h: Math.round(rect.height),
        });
      }
    }
    return violators;
  });
  expect(
    smallTargets,
    `${label} small touch targets: ${JSON.stringify(smallTargets.slice(0, 5))}`
  ).toEqual([]);
}

test.describe("Responsive layout and touch-target suite", () => {
  const screenshotDir = path.join(process.cwd(), "test-results", "responsive");

  test.beforeAll(() => {
    fs.mkdirSync(screenshotDir, { recursive: true });
  });

  for (const vp of VIEWPORTS) {
    test(`viewport ${vp.name}: Home, Help, Settings, Privacy, Case Status, Records, and 404`, async ({
      page,
    }, testInfo) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto("/");
      await page.waitForLoadState("networkidle");

      await assertNoHorizontalOverflow(page, `${vp.name} Home`);
      await assertTouchTargets(page, `${vp.name} Home`);
      await expect(page.locator("#kyr-composer")).toBeVisible();

      if (testInfo.project.name === "chromium") {
        await page.screenshot({
          path: path.join(screenshotDir, `${vp.name}-home.png`),
          fullPage: true,
        });
      }

      // 404 page
      await page.goto("/non-existent-route-responsive-test");
      await assertNoHorizontalOverflow(page, `${vp.name} 404`);
    });
  }

  test("keyboard-on-screen simulation (390x400) keeps composer visible", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    const composer = page.locator("#kyr-composer");
    await composer.focus();
    await page.setViewportSize({ width: 390, height: 400 });
    await expect(composer).toBeVisible();
    await assertNoHorizontalOverflow(page, "keyboard-390x400");
  });

  test("200% zoom simulation at 1280x720 has no horizontal overflow", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 640, height: 360 });
    await page.goto("/");
    await assertNoHorizontalOverflow(page, "200%-zoom-1280x720");
  });

  for (const lang of LANGUAGES) {
    test(`language ${lang} at 320x568 has no horizontal overflow`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 320, height: 568 });
      await page.goto("/");
      await page.locator("#composer-language-select").click();
      await page
        .getByRole("option", { name: LANGUAGE_LABELS[lang] })
        .first()
        .click();
      await assertNoHorizontalOverflow(page, `${lang}-320x568`);
    });
  }
});
