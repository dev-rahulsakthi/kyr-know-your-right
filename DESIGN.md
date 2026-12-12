---
version: alpha
name: KYR Calm Authority
description: >-
  Design system for KYR (Know Your Right), a voice-first legal information app
  for India. Built for people who may be frightened, in a hurry, older, on a
  cheap phone, and reading Hindi, Marathi, Tamil or Bengali. Calm, plain,
  trustworthy; one clear next step on every screen.
colors:
  primary: "#1F3A8A"
  primary-hover: "#172D6B"
  primary-pressed: "#132559"
  primary-soft: "#E8EDF9"
  primary-soft-hover: "#DCE4F7"
  primary-line: "#B9C9F0"
  on-primary: "#FFFFFF"
  neutral:
    paper: "#FAFAF9"
    sunken: "#F6F5F1"
    sidebar: "#F3F1EB"
    surface: "#FFFFFF"
    line: "#E7E4DD"
    line-strong: "#D6D2C9"
    field: "#8A8478"
    ink: "#0F172A"
    muted: "#475569"
    subtle: "#5F5C55"
  danger: "#B42318"
  danger-strong: "#911B12"
  danger-soft: "#FDECEA"
  danger-soft-hover: "#FADBD8"
  warning: "#92400E"
  warning-strong: "#78350F"
  warning-soft: "#FFFBEB"
  warning-line: "#FDE68A"
  success: "#166534"
  success-soft: "#DCFCE7"
  focus: "#1F3A8A"
typography:
  display:
    fontFamily: Plus Jakarta Sans
    fontSize: 32px
    fontWeight: 700
    lineHeight: 1.2
  title-lg:
    fontFamily: Plus Jakarta Sans
    fontSize: 26px
    fontWeight: 700
    lineHeight: 1.25
  title:
    fontFamily: Plus Jakarta Sans
    fontSize: 22px
    fontWeight: 700
    lineHeight: 1.3
  title-sm:
    fontFamily: Plus Jakarta Sans
    fontSize: 18px
    fontWeight: 600
    lineHeight: 1.4
  body-lg:
    fontFamily: Inter
    fontSize: 18px
    fontWeight: 400
    lineHeight: 1.6
  body:
    fontFamily: Inter
    fontSize: 16px
    fontWeight: 400
    lineHeight: 1.6
  body-sm:
    fontFamily: Inter
    fontSize: 15px
    fontWeight: 400
    lineHeight: 1.55
  label:
    fontFamily: Inter
    fontSize: 15px
    fontWeight: 600
    lineHeight: 1.3
  caption:
    fontFamily: Inter
    fontSize: 14px
    fontWeight: 500
    lineHeight: 1.45
  indic-body:
    fontFamily: Noto Sans Devanagari
    fontSize: 17px
    fontWeight: 400
    lineHeight: 1.75
rounded:
  sm: 8px
  md: 12px
  lg: 16px
  full: 9999px
spacing:
  "1": 4px
  "2": 8px
  "3": 12px
  "4": 16px
  "5": 20px
  "6": 24px
  "8": 32px
  "10": 40px
  "12": 48px
  tap: 44px
motion:
  quick:
    duration: 150ms
    timingFunction: ease-out
  standard:
    duration: 250ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  calm:
    duration: 2600ms
    timingFunction: ease-in-out
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    typography: "{typography.label}"
    rounded: "{rounded.full}"
    height: 48px
    padding: 0 20px
  button-primary-hover:
    backgroundColor: "{colors.primary-hover}"
  button-secondary:
    backgroundColor: "{colors.neutral.surface}"
    textColor: "{colors.neutral.ink}"
    typography: "{typography.label}"
    rounded: "{rounded.full}"
    height: 44px
    padding: 0 16px
  button-emergency:
    backgroundColor: "{colors.danger}"
    textColor: "{colors.on-primary}"
    typography: "{typography.label}"
    rounded: "{rounded.full}"
    height: 48px
    padding: 0 20px
  chip-toggle:
    backgroundColor: "{colors.neutral.surface}"
    textColor: "{colors.neutral.muted}"
    typography: "{typography.caption}"
    rounded: "{rounded.full}"
    height: 40px
    padding: 0 14px
  chip-toggle-on:
    backgroundColor: "{colors.primary-soft}"
    textColor: "{colors.primary}"
  card:
    backgroundColor: "{colors.neutral.surface}"
    rounded: "{rounded.lg}"
    padding: 24px
  input:
    backgroundColor: "{colors.neutral.surface}"
    textColor: "{colors.neutral.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.md}"
    height: 48px
    padding: 0 14px
  mic-orb:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    rounded: "{rounded.full}"
    size: 96px
  alert-danger:
    backgroundColor: "{colors.danger-soft}"
    textColor: "{colors.danger-strong}"
    rounded: "{rounded.lg}"
    padding: 20px
---

# KYR Calm Authority

## Overview

KYR helps people in India understand their legal rights, check a court case,
and act fast after a cyber fraud, by speaking in their own language.

The person on the other side of the screen is often **scared** (money just
left their account), **in a hurry** (the fraud report window is hours),
**not a confident reader of English**, sometimes **older**, and usually on a
**small Android phone** with a slow connection. Many will use it with one
hand while on a call with their bank.

Everything in this system follows from five principles:

1. **Calm before clever.** Quiet colours, generous space, no decoration that
   competes with the task. Red is kept for real emergencies only, so that it
   means something when it appears.
2. **One next step.** Every screen answers "what do I do now?" with one primary
   action that is visually dominant. Everything else is secondary.
3. **Voice first; typing is always there, but quiet.** KYR is used mainly by
   speaking. The microphone is the hero of every screen that accepts input and
   nothing competes with it. A slim text field stays on screen for people who
   cannot speak right now (noisy room, keyboard users, screen readers), but it
   is styled as a secondary path. Every important piece of text can be read
   aloud.
6. **Less on screen.** If a control is not needed to finish the task on this
   screen, it lives in Settings or the phone's "More options" sheet. No
   slogans, no feature badges, no duplicate controls (one microphone per task).
4. **Every script is a first-class script.** Devanagari, Tamil and Bengali need
   more size and line height than Latin. Layouts must survive text that is 40%
   longer than English and never truncate an instruction.
5. **Honest trust.** We say what KYR does *not* do (it never files for you,
   never asks for an OTP or PIN). Trust comes from plain words and visible
   sources, not from badges that look like buttons.

The target is **WCAG 2.2 level AA** everywhere, plus three AAA rules we adopt
on purpose: 44 px touch targets (2.5.5), 7:1 contrast for body text where the
palette allows, and no reliance on timing.

## Colors

The palette is a warm off-white paper, deep "court navy" ink and one navy
accent. Warm neutrals keep it from feeling like a bank or a government form.

| Token | Hex | Use | Contrast |
| --- | --- | --- | --- |
| `primary` | #1F3A8A | Primary buttons, links, selected states, focus ring | 9.9:1 on paper |
| `primary-hover` | #172D6B | Hover on primary | |
| `primary-soft` | #E8EDF9 | Selected chip, info callout background | ink text 15.2:1 |
| `neutral.paper` | #FAFAF9 | App background | |
| `neutral.surface` | #FFFFFF | Cards, inputs, menus | |
| `neutral.sunken` | #F6F5F1 | Wells inside cards, read-only fields | |
| `neutral.sidebar` | #F3F1EB | Navigation rail | |
| `neutral.line` | #E7E4DD | Dividers, card borders | decorative only |
| `neutral.line-strong` | #D6D2C9 | Decorative borders only | |
| `neutral.field` | #8A8478 | Input, checkbox and select borders | 3.7:1 on surface (WCAG 1.4.11) |
| `neutral.ink` | #0F172A | Headings and body text | 17.1:1 on paper |
| `neutral.muted` | #475569 | Secondary text, helper text | 7.3:1 on paper |
| `neutral.subtle` | #5F5C55 | Tertiary text, timestamps, counters (never below 14 px) | 6.4:1 on paper |
| `danger` | #B42318 | Emergency buttons, destructive actions, error text | 6.3:1 on paper |
| `danger-soft` | #FDECEA | Emergency banner background | |
| `warning` | #92400E | Deadlines and cautions | 6.8:1 on warning-soft |
| `success` | #166534 | Done, saved, verified | 6.5:1 on success-soft |

Rules:

- **Red is for emergencies and destruction only.** "Call 1930", "Call for
  help", "Delete my data". Never for decoration, never for a brand accent.
- **Colour never carries meaning alone.** A status always has a word and an
  icon too ("Listening", "Saved", "Overdue by 2 days").
- Text below 18 px uses only `ink`, `muted`, `subtle`, `primary`, `danger`,
  `warning-strong` or `success`, which all pass 4.5:1 on every background we use.
- No pure black. No raw hex in components: use the tokens (`bg-primary`,
  `text-muted`, `border-line`), which are defined once in `src/app/globals.css`.

## Typography

Headings use **Plus Jakarta Sans** (friendly, open, confident). Body text
uses **Inter**. Indian scripts fall back to **Noto Sans Devanagari / Tamil /
Bengali**, which are loaded with the page so text never changes font halfway
through.

| Level | Size / line height | Use |
| --- | --- | --- |
| `display` | 32 / 1.2, 700 | The one hero question per screen ("Speak your problem") |
| `title-lg` | 26 / 1.25, 700 | Page titles |
| `title` | 22 / 1.3, 700 | Card titles |
| `title-sm` | 18 / 1.4, 600 | Section and list-item titles |
| `body-lg` | 18 / 1.6 | Answers from KYR, the main reading text |
| `body` | 16 / 1.6 | Default text, inputs |
| `body-sm` | 15 / 1.55 | Dense help text, table cells |
| `label` | 15 / 1.3, 600 | Buttons and form labels |
| `caption` | 14 / 1.45, 500 | Metadata, hints, footers |

Rules:

- **14 px is the floor.** No text smaller than 14 px anywhere, in any language.
- Indian-script text gets `line-height` of at least 1.7 and **zero
  letter-spacing** (tracking breaks conjuncts and matras). The `.indic-reading`
  class does this.
- Inputs are at least 16 px so phones never zoom on focus.
- Two weights per screen is normal: 400 for reading, 600/700 for emphasis.
- Line length for reading text is held to about 70 characters (`max-w-prose`).
- Never set instructions in all caps; Indian scripts have no case and English
  caps are slower to read.

## Layout

- **Mobile first.** Design at 360 × 740 first; the app must be fully usable at
  320 px wide and at 200% browser zoom with no horizontal scrolling.
- A 4 px grid. Common gaps: 8 within a control group, 16 between related
  items, 24 inside cards, 32 between sections.
- **Phone (< 768 px):** one column. A compact top bar (menu, page title,
  "Call for help", overflow menu): nothing else, and nothing may be cut off.
  The primary task of each screen starts above the fold at 360 × 740.
- **Tablet and desktop (≥ 1024 px):** a 280 px navigation rail on the left,
  content in a centred column of at most 880 px (reading screens) or 1040 px
  (forms with side-by-side fields).
- Safe areas: respect `env(safe-area-inset-*)` for notches and gesture bars.
- Sticky elements: only the top bar and the chat composer. Never two sticky
  bars competing for a small screen.

## Elevation & Depth

KYR is mostly flat. Depth tells you what you can touch, not how fancy it is.

- **Level 0:** the paper background.
- **Level 1:** cards: white surface, 1 px `line` border, no shadow or a
  1 px soft shadow.
- Inputs: 1 px `field` border, so their edge is visible to people with low
  vision.
- **Level 2:** menus, popovers, the composer: `0 8px 24px rgba(15,23,42,0.08)`.
- **Level 3:** dialogs and the mobile drawer, with a 40% ink scrim behind them.
- Never stack more than two levels in one place.

## Shapes

- Cards and alerts `lg` (16 px, `rounded-2xl`), inputs and wells `md` (12 px, `rounded-xl`), small tags `sm` (8 px, `rounded-lg`).
- Buttons and chips are **pills** (`full`). A pill is always something you can
  press; a static label is never shaped like a pill. (This is why the home
  screen shows its promises as plain text with icons, not as chips.)
- Icons: Lucide, 1.75 stroke, 20 px in buttons, 16 px minimum, always paired
  with a visible label except for universally known controls (menu, close,
  send), which then carry an `aria-label`.

## Motion & Micro-interaction

- Motion explains a change of state; it never decorates.
- `quick` (150 ms) for hover and press, `standard` (250 ms) for panels and
  steps, `calm` (2.6 s) only for the idle "breathing" of the microphone.
- The microphone has four states, each with a different **shape, label and
  colour**: Ready (navy, mic icon, "Tap to speak"), Listening (navy with moving
  bars, "Listening… tap to stop"), Thinking (spinner, "Thinking…"), Speaking
  (speaker icon, "Speaking… tap to stop").
- Everything that moves stops under `prefers-reduced-motion: reduce`; state is
  still shown by label and icon.
- Nothing flashes more than three times a second. Nothing auto-advances on a
  timer: the person moves on when they are ready.

## Voice & Content Strategy

- **Plain words, short sentences.** Aim for a reading age of 12. "Call 1930
  now", not "Contact the National Cyber Crime Helpline".
- **Talk to one person**: "you", never "the user" or "the victim".
- **Lead with the action**, then the reason: "Call 1930 now. The sooner it is
  reported, the better the chance the money can be stopped."
- **Every visible string is translated** in all five languages (`npm run
  i18n:check` blocks hard-coded strings). Translations are written, not
  transliterated, except for words people really say in English ("UPI",
  "OTP", "screenshot").
- Buttons say what happens: "Prepare my complaint", not "Submit".
- Errors say what went wrong and what to do next, without blame.
- Legal safety line on every answer screen: "Information, not legal advice.
  Free legal aid: NALSA 15100."
- Spoken replies mirror the screen text; nothing is said that is not shown.

## Components

- **Top bar:** menu (phone), page title on inner screens (truncates first),
  "Call for help" (red pill, "Help" on phones, always visible except on Help),
  "More options" on phones. Nothing else: voice replies and hands-free live in
  Settings and the phone's More sheet.
- **Home (voice) screen, top to bottom:** one question ("Speak your
  problem"), the mic orb with its state line, "Speaking in [language ▾]", a
  "Try saying" line with two tappable examples, the quiet text field, the
  legal-information line. Waveform bars appear only while listening or
  speaking.
- **Navigation rail / drawer:** primary tasks first (New chat, Case status,
  Check my records, Cyber fraud help, Help); Settings and Privacy at the
  bottom. A destructive action ("Clear my data") may sit at the bottom of the
  rail only behind an inline confirm step with a red "Clear" and a neutral
  "Cancel", both full-size buttons.
- **Mic orb:** 96 px (84 px on phones), the largest control on the screen,
  with its state label directly below it.
- **Composer (home):** one pill row: attach, text field, send. Send is
  outlined while empty and fills navy once there is something to send. The
  language picker lives with the microphone, not in the composer.
- **Buttons:** primary (navy), secondary (white with border), emergency (red),
  quiet (text only). Heights 48 / 44 / 48 / 44. One primary per view.
- **Toggle chips:** 40 px tall plus a 44 px hit area, `role="switch"` with
  `aria-checked`, a visible On/Off word.
- **Cards:** white, 16 px radius, 1 px line border, 24 px padding (20 on phones).
- **Alerts:** danger (emergency, with a call button), warning (deadlines),
  info (primary-soft). Each has an icon and a heading.
- **Stepper:** full pills on desktop; on phones a single line "Step 2 of 5 ·
  Check details" with a progress bar, so the task stays above the fold.
- **Focus ring:** 3 px `focus` ring with a 2 px offset on every interactive
  element, keyboard only (`:focus-visible`). Never removed.

## Do's and Don'ts

**Do**

- Put the one most useful action first and make it the biggest.
- Show the emergency number before anything else when money or safety is at
  risk.
- Test every screen in Hindi and Tamil at 360 px wide before calling it done.
- Use tokens (`text-muted`, `bg-surface`) instead of raw hex values.
- Give every icon-only button an `aria-label`, every input a visible label,
  every status a word.

**Don't**

- Don't use text smaller than 14 px.
- Don't use red, pills or bold for decoration.
- Don't hide typing behind voice or voice behind typing.
- Don't truncate instructions, numbers (UTR, CNR, phone) or legal text.
  Truncate only titles, and offer the full text.
- Don't auto-play sound without the person having asked for voice replies.
- Don't ask for an OTP, PIN, password or full account number, ever.

## Responsive Behavior

| Width | Layout |
| --- | --- |
| 320–767 px | One column; drawer navigation; compact stepper; full-width buttons in forms; voice toggles in the overflow menu |
| 768–1023 px | One column, wider margins; voice toggles in the top bar |
| ≥ 1024 px | Navigation rail + centred content column |
| Landscape phone (height ≤ 500 px) | Compact top bar, 72 px mic orb |

## Agent Prompt Guide

When you change the UI of this repo:

1. Use the tokens from `src/app/globals.css` (`bg-paper`, `bg-surface`,
   `text-ink`, `text-muted`, `border-line`, `bg-primary`, `text-danger` …) and
   the type scale (`text-caption`, `text-body-sm`, `text-body`, `text-title` …).
   No raw hex values in class names.
2. Never write text smaller than `text-caption` (14 px).
3. Every interactive element: at least 44 × 44 px hit area, visible
   `focus-visible` ring, an accessible name.
4. Add every new string to all five language catalogs.
5. Check the screen at 360 px wide in Hindi before finishing; run
   `npm run test:a11y`.
