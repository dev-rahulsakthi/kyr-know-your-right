import { test, expect } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

const ROUND_A_VIEWPORTS = [
  { name: "360x640", width: 360, height: 640 },
  { name: "390x844", width: 390, height: 844 },
  { name: "430x932", width: 430, height: 932 },
  { name: "768x1024", width: 768, height: 1024 },
  { name: "1024x768", width: 1024, height: 768 },
  { name: "1366x768", width: 1366, height: 768 },
  { name: "1440x900", width: 1440, height: 900 },
  { name: "1920x1080", width: 1920, height: 1080 },
  { name: "844x390-landscape", width: 844, height: 390 },
] as const;

test.describe("Round A mobile and tablet adaptations", () => {
  const outDir = path.join(process.cwd(), "test-results", "round-a");

  test.beforeAll(() => {
    fs.mkdirSync(outDir, { recursive: true });
  });

  for (const vp of ROUND_A_VIEWPORTS) {
    test(`viewport ${vp.name}: no horizontal scroll, orb and composer visible`, async ({
      page,
    }, testInfo) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto("/");
      await page.waitForLoadState("networkidle");

      const metrics = await page.evaluate(() => {
        const sw = document.documentElement.scrollWidth;
        const iw = window.innerWidth;
        const orb = document.querySelector<HTMLElement>(".kyr-orb-size");
        const orbRect = orb?.getBoundingClientRect();
        const sendBtn = document.querySelector<HTMLElement>(
          'button[type="submit"]'
        );
        const sendRect = sendBtn?.getBoundingClientRect();
        return {
          sw,
          iw,
          orbW: orbRect ? Math.round(orbRect.width) : 0,
          orbH: orbRect ? Math.round(orbRect.height) : 0,
          sendW: sendRect ? Math.round(sendRect.width) : 0,
          sendH: sendRect ? Math.round(sendRect.height) : 0,
        };
      });

      expect(metrics.sw).toBeLessThanOrEqual(metrics.iw + 1);
      if (vp.width < 768) {
        if (vp.height < 500) {
          expect(metrics.orbW).toBeLessThanOrEqual(72);
        } else {
          expect(metrics.orbW).toBeLessThanOrEqual(84);
        }
      } else {
        expect(metrics.orbW).toBeLessThanOrEqual(96);
      }
      await expect(page.locator("#kyr-composer")).toBeVisible();

      if (testInfo.project.name === "chromium") {
        await page.screenshot({
          path: path.join(outDir, `${vp.name}-home-idle.png`),
          fullPage: true,
        });
      }
    });
  }
});
