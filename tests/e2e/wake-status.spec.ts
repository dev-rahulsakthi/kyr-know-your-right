import { test, expect } from "@playwright/test";

test("Hands-free status pill stays visible above input box when scrolled and shows listening on wake", async ({
  page,
}) => {
  await page.context().grantPermissions(["microphone"]);
  await page.addInitScript(() => {
    class MockSpeechRecognition {
      continuous = true;
      interimResults = true;
      lang = "en-IN";
      maxAlternatives = 5;
      onresult: ((e: unknown) => void) | null = null;
      onerror: ((e: unknown) => void) | null = null;
      onend: (() => void) | null = null;
      onaudiostart: (() => void) | null = null;
      start() {
        (window as unknown as { __mockWakeRec?: MockSpeechRecognition }).__mockWakeRec = this;
        this.onaudiostart?.();
      }
      stop() {}
      abort() { this.onend?.(); }
    }
    (window as unknown as { SpeechRecognition: typeof MockSpeechRecognition }).SpeechRecognition =
      MockSpeechRecognition;
    (window as unknown as { webkitSpeechRecognition: typeof MockSpeechRecognition }).webkitSpeechRecognition =
      MockSpeechRecognition;
  });

  await page.route("**/api/health", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        sarvamConfigured: false,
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
        reply: "Line 1\n\n".repeat(25),
        isFallback: true,
        sources: [],
      }),
    });
  });

  await page.goto("/");
  const input = page.locator("#kyr-composer");
  await input.fill("What are my rights?");
  await input.press("Enter");

  const pill = page.getByTestId("hands-free-status-pill");
  await expect(pill).toBeVisible();
  await expect(pill).toBeInViewport();

  await page.evaluate(() => {
    const rec = (window as unknown as { __mockWakeRec?: { onresult?: (e: unknown) => void } }).__mockWakeRec;
    rec?.onresult?.({
      resultIndex: 0,
      results: [
        Object.assign([{ transcript: "hey kural" }], {
          isFinal: false,
          length: 1,
        }),
      ],
    });
  });

  await expect(pill.getByRole("button", { name: "Send voice" })).toBeVisible();
  await expect(pill).toBeInViewport();
});
