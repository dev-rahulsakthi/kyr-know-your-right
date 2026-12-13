import { expect, test, type Page, type WebSocketRoute } from "@playwright/test";

interface MockSession {
  socket: WebSocketRoute;
  history: unknown[];
  endTurns: number;
  closed: boolean;
}

async function mockVoice(page: Page, { failFirst = false } = {}) {
  const sessions: MockSession[] = [];
  const typedQuestions: string[] = [];
  await page.addInitScript(() => {
    // A silent stream lets transcripts and turn timing come from the mock socket.
    navigator.mediaDevices.getUserMedia = async () => {
      const context = new AudioContext();
      const destination = context.createMediaStreamDestination();
      await context.resume();
      return destination.stream;
    };
  });

  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === "/api/health") {
      return route.fulfill({ json: {
        vertexLiveConfigured: true,
        sttConfigured: true,
        vertexLiveWsUrl: "ws://127.0.0.1:3000/ws/vertex-live",
      } });
    }
    if (url.pathname === "/api/chat") {
      typedQuestions.push(route.request().postDataJSON().message);
      return route.fulfill({ json: { reply: "Reply to typed question", sources: [] } });
    }
    return route.fulfill({ json: {} });
  });

  await page.routeWebSocket("**/ws/vertex-live", (socket) => {
    const session: MockSession = { socket, history: [], endTurns: 0, closed: false };
    sessions.push(session);
    socket.onClose(() => { session.closed = true; });
    socket.onMessage((raw) => {
      const message = JSON.parse(String(raw));
      if (message.type === "start") {
        session.history = message.history;
        if (failFirst && sessions.length === 1) {
          socket.send(JSON.stringify({ type: "fallback", reason: "test_connection_failure" }));
        } else {
          socket.send(JSON.stringify({ type: "ready" }));
        }
      }
      if (message.type === "end_turn") session.endTurns++;
      if (message.type === "stop") session.closed = true;
    });
  });
  await Promise.all([page.waitForResponse("**/api/health"), page.goto("/")]);
  return { sessions, typedQuestions };
}

function send(session: MockSession, type: string, text?: string) {
  session.socket.send(JSON.stringify({ type, text }));
}

async function startVoice(page: Page) {
  await page.getByRole("button", { name: "Tap to speak", exact: true }).click();
  await expect(page.getByRole("region", { name: "Live voice" }).getByRole("status")).toHaveText("Listening...");
}

test.describe("live voice conversation", () => {
  test.skip(({ browserName }) => browserName !== "chromium", "Uses Chromium's fake microphone");

  test("New chat closes the previous session and starts with its own history", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const { sessions } = await mockVoice(page);
    await startVoice(page);
    const previous = sessions[0];
    send(previous, "input_transcript", "Private question from the previous chat");
    await expect(page.getByText("Private question from the previous chat", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Send voice", exact: true }).click();
    await expect.poll(() => previous.endTurns).toBe(1);

    await page.getByRole("button", { name: "New chat", exact: true }).click();
    await expect.poll(() => previous.closed).toBe(true);
    await expect(page.getByText("Private question from the previous chat", { exact: true })).toHaveCount(0);
    await expect(page.getByRole("region", { name: "Live voice" })).toHaveCount(0);

    await startVoice(page);
    expect(sessions[1].history).toEqual([]);
    send(sessions[1], "input_transcript", "Question for the new chat");
    send(sessions[1], "output_transcript", "Reply for the new chat");
    send(sessions[1], "turn_complete");
    await expect(page.getByText("Reply for the new chat", { exact: true })).toHaveCount(1);
    await expect(page.getByText("Private question from the previous chat", { exact: true })).toHaveCount(0);
  });

  test("a single toolbar stays in place and shows when a turn is waiting for a reply", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const { sessions } = await mockVoice(page);
    await startVoice(page);
    const toolbar = page.getByRole("region", { name: "Live voice" });
    const sendVoice = toolbar.getByRole("button", { name: "Send voice", exact: true });
    const endVoice = toolbar.getByRole("button", { name: "End voice", exact: true });
    await expect(page.getByRole("button", { name: "Mute", exact: true })).toHaveCount(1);
    const initialPosition = await endVoice.boundingBox();

    send(sessions[0], "input_transcript", "My first voice turn");
    await toolbar.getByRole("button", { name: "Mute", exact: true }).click();
    expect(sessions[0].endTurns).toBe(0);
    await sendVoice.click();
    await expect(toolbar.getByRole("status")).toHaveText("Question sent. Waiting for a reply…");
    await expect(sendVoice).toBeDisabled();
    await expect.poll(() => sessions[0].endTurns).toBe(1);

    sessions[0].socket.send(JSON.stringify({
      type: "audio",
      data: Buffer.alloc(24_000).toString("base64"),
      mimeType: "audio/pcm;rate=24000",
    }));
    await expect(toolbar.getByRole("status")).toHaveText("Speaking...");

    send(sessions[0], "output_transcript", "Reply to the first voice turn");
    send(sessions[0], "turn_complete");
    await expect(page.getByText("Reply to the first voice turn", { exact: true })).toHaveCount(1);
    await toolbar.getByRole("button", { name: "Unmute", exact: true }).click();
    await expect(toolbar.getByRole("status")).toHaveText("Listening...");
    const finalPosition = await endVoice.boundingBox();
    expect(initialPosition).not.toBeNull();
    expect(finalPosition).not.toBeNull();
    expect(Math.abs(initialPosition!.y - finalPosition!.y)).toBeLessThan(12);
  });

  test("switching to typing lets the user edit the voice draft or discard it and send", async ({ page }) => {
    const { sessions, typedQuestions } = await mockVoice(page);
    await startVoice(page);
    send(sessions[0], "input_transcript", "Unfinished spoken question");
    await expect(page.getByText("Unfinished spoken question", { exact: true })).toBeVisible();
    const composer = page.locator("#kyr-composer");
    await composer.fill("Typed details");
    await composer.press("Enter");
    await expect(page.getByText("You have an unsent voice draft.")).toBeVisible();
    expect(typedQuestions).toEqual([]);
    await page.getByRole("button", { name: "Use voice draft" }).click();
    await expect(composer).toHaveValue("Typed details\nUnfinished spoken question");
    await expect(composer).toBeFocused();
    await composer.press("Enter");
    await expect.poll(() => typedQuestions).toEqual(["Typed details\nUnfinished spoken question"]);

    await page.getByRole("button", { name: "Start voice input", exact: true }).click();
    await expect(page.getByRole("region", { name: "Live voice" }).getByRole("status")).toHaveText("Listening...");
    send(sessions[1], "input_transcript", "A voice draft to discard");
    await expect(page.getByText("A voice draft to discard", { exact: true })).toBeVisible();
    await composer.fill("Typed question only");
    await composer.press("Enter");
    await page.getByRole("button", { name: "Discard draft and send" }).click();
    await expect.poll(() => typedQuestions.at(-1)).toBe("Typed question only");
    await expect(page.getByText("A voice draft to discard", { exact: true })).toHaveCount(0);
  });

  test("the first-chat connection failure offers retry, recording, and typing", async ({ page }) => {
    const { sessions } = await mockVoice(page, { failFirst: true });
    await page.getByRole("button", { name: "Tap to speak", exact: true }).click();
    const retry = page.getByRole("button", { name: "Retry live voice" });
    const record = page.getByRole("button", { name: "Record a question" });
    const type = page.getByRole("button", { name: "Type instead" });
    await expect(retry).toBeVisible();
    await expect(record).toBeVisible();
    await expect(type).toBeVisible();

    await retry.click();
    await expect(page.getByRole("region", { name: "Live voice" })).toBeVisible();
    send(sessions[1], "input_transcript", "Draft to keep after a disconnect");
    await expect(page.getByText("Draft to keep after a disconnect", { exact: true })).toBeVisible();
    send(sessions[1], "fallback");
    await type.click();
    const composer = page.locator("#kyr-composer");
    await expect(composer).toBeFocused();
    await expect(composer).toHaveValue("Draft to keep after a disconnect");

    await startVoice(page);
    send(sessions[2], "fallback");
    await record.click();
    await expect(page.getByRole("button", { name: "Send voice", exact: true })).toBeVisible();
    expect(sessions).toHaveLength(3);
    await expect(page.getByRole("region", { name: "Live voice" })).toHaveCount(0);
  });
});
