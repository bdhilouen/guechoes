---
version: alpha
name: Guechoes
description: Echo field-scanner quiz UI. Flat, sharp, image-first.
colors:
  primary: "#D9C27A"
  on-primary: "#17140A"
  neutral: "#0E0F11"
  surface: "#17191C"
  surface-hover: "#1F2226"
  line: "#2C2F34"
  on-surface: "#ECEAE4"
  muted: "#A3A7AE"
  success: "#6FCF97"
  error: "#F07167"
typography:
  display:
    fontFamily: Barlow Condensed
    fontSize: 40px
    fontWeight: 600
    lineHeight: 1
  title:
    fontFamily: Barlow Condensed
    fontSize: 24px
    fontWeight: 600
    lineHeight: 1.15
  body:
    fontFamily: Barlow
    fontSize: 16px
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: Barlow
    fontSize: 14px
    fontWeight: 500
    lineHeight: 1.3
spacing:
  xs: 4px
  sm: 8px
  md: 16px
  lg: 24px
  xl: 40px
rounded:
  none: 0px
  sm: 2px
motion:
  state-change:
    duration: 100ms
    timingFunction: ease-out
  image-enter:
    duration: 180ms
    timingFunction: ease-out
components:
  answer-row:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.on-surface}"
    typography: "{typography.title}"
    rounded: "{rounded.sm}"
    height: 56px
  answer-row-hover:
    backgroundColor: "{colors.surface-hover}"
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    typography: "{typography.title}"
    rounded: "{rounded.sm}"
    height: 48px
---

# Guechoes

## Overview

A fan-made Wuthering Waves Echo quiz. It should feel like a field scanner or bestiary made by a player, not a SaaS dashboard. The Echo artwork is the only rich visual; everything around it is quiet. Dense enough that a full question fits on one screen.

## Colors

Warm graphite neutrals with one accent.

- `primary` marks only the main action, the current selection and the current streak.
- `success` and `error` appear only as answer feedback.
- No other accent colors (remove the cyan and the teal pill).
- No gradients, glows or colored shadows.

## Typography

Barlow Condensed for names, headings and numbers. Barlow for everything else. Self-host via `@fontsource`.

- Sentence case everywhere. No letter-spaced all-caps.
- Minimum text size is 14px.
- Use `font-variant-numeric: tabular-nums` for streaks.

## Layout

- One content column, `max-width: 960px`, the same on every screen, 16px side gutter.
- `html { scrollbar-gutter: stable; }` so the header never shifts between screens.
- Header: 56px, wordmark left, EN/ID right.
- Home: the playable mode is one large row with a Play button and best streak. Unreleased modes are a compact text list below (name + "Soon"), not cards.
- Quiz at 900px and wider: two columns. Image left (up to 440px square), answers stacked right, stats above the answers.
- Quiz below 900px: stats, image (`min(100%, 40vh)`), answers stacked.
- At 1366x650 and 1920x950 viewports the whole question must be visible without scrolling.

## Elevation & Depth

Flat. Depth comes from the step between `neutral` and `surface` and from 1px `line` dividers. No box shadows. Never put a bordered box inside another bordered box.

## Shapes

Corners are 0 to 2px. No pills. The one signature shape: the image frame has a 16px cut on its top-right corner (`clip-path`). Use it nowhere else.

## Motion & Micro-interaction

Feedback is instant (`state-change`). A new image fades in (`image-enter`). No hover lift, no scale, no looping animation. Honor `prefers-reduced-motion`.

## Voice & Content Strategy

- Short and specific, like a player talking. No marketing lines.
- Delete "Lightweight, accessible, and straight to the quiz" and "Playable now".
- Home intro: "161 Echoes. How long can you keep a streak?" (count comes from data).
- ID: "161 Echo. Seberapa panjang streak kamu?"
- Quiz heading: "Which Echo is this?" / "Echo apa ini?"
- All strings go through the existing EN/ID dictionary.

## Components

- **Wordmark:** text only. Remove the diamond box.
- **Icons:** no Unicode glyphs as decoration (◈ ◎ ✦ ◆). Use none.
- **Back:** plain text link with arrow, no box, hit area at least 44px.
- **Stats:** plain inline text, e.g. "Streak 0 · Best 40 · Warm-up". Must not look clickable.
- **Image frame:** `surface` background, image fills it with `object-fit: contain`, no corner brackets. Reserve the size to avoid layout shift.
- **Answer row:** full width, left-aligned name, one key hint (1 to 4) on the right. Remove the A to D badges. Long names wrap.
- **Answer states:** default, hover, `:focus-visible` (2px `primary` outline), correct (`success` 2px border + "Correct" text), wrong (`error` 2px border + "Wrong" text), disabled after answering. Never rely on color alone.
- **Keyboard hint:** "Press 1-4" while answering. Show the Enter hint only when Enter does something. Hide hints on touch devices.
- **Loading and error:** skeleton the size of the image; on failure show "Image didn't load" with a Retry button.
- **Footer:** keep the fan-project disclaimer as one line of `muted` text.

## Do's and Don'ts

- Do let the Echo image be the largest thing on the quiz screen.
- Do use alignment and spacing to group before adding a border.
- Don't add gradient lines, glows, badges or decorative dots.
- Don't give unreleased features the same weight as playable ones.
- Don't copy Wuthering Waves UI assets or logos.
- Do keep text contrast at WCAG AA or better.
