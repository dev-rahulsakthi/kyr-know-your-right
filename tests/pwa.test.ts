import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { VERIFIED_HELPLINES } from "../src/lib/helplines";
import {
  SW_CACHE_NAME,
  SW_PRECACHE_URLS,
  shouldHandleSwFetch,
} from "../src/lib/sw-routing";

test("sw-routing never handles /api/, non-GET, or cross-origin requests", () => {
  assert.equal(shouldHandleSwFetch("/api/chat", "GET", true), false);
  assert.equal(shouldHandleSwFetch("/api/stt", "POST", true), false);
  assert.equal(shouldHandleSwFetch("/api/health", "GET", true), false);
  assert.equal(shouldHandleSwFetch("/", "POST", true), false);
  assert.equal(shouldHandleSwFetch("/", "GET", false), false);
  assert.equal(shouldHandleSwFetch("/", "GET", true), true);
  assert.equal(shouldHandleSwFetch("/offline.html", "GET", true), true);
  assert.ok(SW_CACHE_NAME.startsWith("kyr-shell-"));
  assert.ok(SW_PRECACHE_URLS.includes("/offline.html"));
  assert.ok(SW_PRECACHE_URLS.includes("/icon-192.png"));
  assert.ok(SW_PRECACHE_URLS.includes("/icon-512.png"));
});

test("public/sw.js skips /api/ and non-GET requests and caches visited pages", () => {
  const swPath = path.join(process.cwd(), "public", "sw.js");
  const swText = fs.readFileSync(swPath, "utf8");
  assert.match(swText, /req\.method\s*!==\s*"GET"/);
  assert.match(swText, /startsWith\("\/api\/"\)/);
  assert.match(swText, /\/offline\.html/);
  assert.match(swText, /cache\.put\(req,\s*clone\)/);
  assert.match(swText, /NAV_TIMEOUT_MS/);
});

test("manifest.webmanifest is valid JSON with required PWA fields and icons", () => {
  const manifestPath = path.join(
    process.cwd(),
    "public",
    "manifest.webmanifest"
  );
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8")) as {
    name: string;
    short_name: string;
    start_url: string;
    display: string;
    background_color: string;
    theme_color: string;
    icons: Array<{ src: string; sizes?: string }>;
  };

  assert.equal(manifest.short_name, "KYR");
  assert.equal(manifest.start_url, "/");
  assert.equal(manifest.display, "standalone");
  assert.equal(manifest.background_color, "#FAFAF9");
  assert.equal(manifest.theme_color, "#1F3A8A");
  assert.ok(manifest.icons.some((i) => i.src === "/icon-192.png" && i.sizes === "192x192"));
  assert.ok(manifest.icons.some((i) => i.src === "/icon-512.png" && i.sizes === "512x512"));
  assert.ok(manifest.icons.some((i) => i.src === "/icon.svg"));
  assert.ok(manifest.icons.some((i) => i.src === "/kyr-logo.png"));
});

test("public/offline.html includes every verified helpline number", () => {
  const offlinePath = path.join(process.cwd(), "public", "offline.html");
  const html = fs.readFileSync(offlinePath, "utf8");
  for (const h of VERIFIED_HELPLINES) {
    assert.ok(
      html.includes(`tel:${h.number}`) && html.includes(h.number),
      `offline.html must include ${h.number}`
    );
  }
});
