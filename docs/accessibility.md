# KYR (Know Your Right) — Accessibility Notes

- **Maintained by:** Nellai Habitants
- **Automated Check:** `@axe-core/playwright` (`tests/e2e/a11y.spec.ts`)

---

## What Was Checked

1. **Speaking Speed Control (`SettingsPanel`, `src/lib/settings.ts`, `src/lib/speech-client.ts`, `src/app/api/tts/route.ts`)**:
   - Four steps in Settings: **Very slow** (`0.75`), **Slow** (`0.85`), **Normal** (`1.0`, default), **Fast** (`1.2`), clamped to `[0.5, 2.0]`.
   - Applied to Sarvam TTS via the `pace` parameter on `POST /api/tts` (supported by `sarvamai` `TextToSpeechRequest.pace`) and to browser `speechSynthesis` fallback via `utterance.rate`.
   - Includes a **Test voice** button in Settings that speaks a sample sentence at the selected speed and language.
2. **Screen Reader & Keyboard Support**:
   - Icon-only buttons carry translated `aria-label` attributes (verified by `npm run i18n:check`).
   - Microphone state announcements (`listening` / `stopped`) are exposed via a polite `aria-live="polite"` region in `src/app/page.tsx`.
   - The emergency danger banner uses `role="alert"` and `aria-live="assertive"`.
   - Interactive controls include `focus-visible` outlines.
3. **Reduced Motion**:
   - `MotionConfig reducedMotion="user"` wraps the app in `src/app/page.tsx`, and `@media (prefers-reduced-motion: reduce)` in `src/app/globals.css` disables CSS animations and transitions.
4. **One-Tap Helplines & Printable Checklists**:
   - Verified helplines render as `tel:` links with the phone number visible as text.
   - Printable checklists use `@media print` with large font (`16pt`), high contrast, and no personal data.

---

## How to Rerun the Automated Accessibility Check

Start the app (or let Playwright's `webServer` start it on port `3000`) and run:

```bash
npm run test:a11y
```

This opens the Home screen, Help, Settings, and Privacy and about, runs `AxeBuilder`, and fails on any `serious` or `critical` violation.

---

## Manual Lighthouse Steps

1. Start the production build locally (`npm run build && npm run start`) or open the hosted URL in Google Chrome.
2. Open Chrome DevTools (`F12`) -> **Lighthouse** tab.
3. Select **Accessibility** (and **Best Practices** if desired) for both **Mobile** and **Desktop** presets.
4. Click **Analyze page load** on `/`, then repeat after opening **Help**, **Settings**, and **Privacy and about**.
5. Record any remaining warnings or contrast issues to fix before release.
