import { test, expect } from "@playwright/test";

test("Stop button appears only while speaking, is keyboard focusable, and disappears when pressed", async ({
  page,
}) => {
  await page.route("**/api/health", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        sarvamConfigured: false,
        vertexLiveConfigured: true,
        groqConfigured: false,
        geminiConfigured: false,
        anthropicConfigured: false,
        ecourtsConfigured: false,
        aiAvailable: false,
        activeLlm: "none",
      }),
    });
  });

  await page.route("**/api/chat", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        reply: "This is a test legal information reply.",
        isFallback: true,
        sources: [],
      }),
    });
  });

  // Hold /api/tts open until aborted by Stop button
  await page.route("**/api/tts", async (route) => {
    await new Promise((r) => setTimeout(r, 15_000));
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ audios: [] }),
    });
  });

  await page.goto("/");
  const stopBannerBtn = page.getByRole("button", { name: /Stop speaking/i }).first();
  await expect(stopBannerBtn).toBeHidden();

  const input = page.locator("#kyr-composer");
  await input.fill("What are my rights?");
  await input.press("Enter");

  await expect(stopBannerBtn).toBeVisible();
  await stopBannerBtn.focus();
  await expect(stopBannerBtn).toBeFocused();
  await stopBannerBtn.press("Enter");

  await expect(stopBannerBtn).toBeHidden();
});
