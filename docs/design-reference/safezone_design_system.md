---
name: "SafeZone Industrial Safety"
description: "An authoritative, high-contrast industrial safety design system built for rapid incident reporting and critical emergency response in factories, warehouses, and construction sites."
---

## Overview

SafeZone is designed as a calm, authoritative, and unmistakable enterprise safety platform for industrial workers, supervisors, safety managers, and site administrators. On the factory floor or in a dimly lit warehouse, users may be wearing gloves, moving quickly, or responding to an active hazard. The interface prioritizes legibility, large touch targets, strict semantic color discipline, and zero visual clutter.

The design language follows a **Corporate / Modern** industrial approach: crisp white cards (`#FFFFFF`) resting on a cool light-slate canvas (`#F4F6F8`), anchored by deep navy (`#172B3A`) for primary brand actions and navigation. Decorative gradients, glassmorphism, and ornamental illustrations are strictly avoided.

## Colors

Color is strictly functional. Neutral surfaces keep the workspace calm so that semantic status colors—red for critical emergencies, amber for high-priority warnings, green for safe/resolved states, and blue for informational updates—carry immediate, unambiguous meaning. Color is always paired with an icon and a clear text label.

```yaml
colors:
  primary: "#172B3A"
  on-primary: "#FFFFFF"
  primary-container: "#E6F2FF"
  on-primary-container: "#081D2C"
  background: "#F4F6F8"
  on-background: "#172B3A"
  surface: "#FFFFFF"
  on-surface: "#172B3A"
  surface-container: "#EEF1F6"
  surface-container-high: "#DFE3E8"
  on-surface-variant: "#43474C"
  outline: "#73777C"
  outline-variant: "#DFE3E8"
  critical: "#D92D35"
  on-critical: "#FFFFFF"
  critical-container: "#FFEDEB"
  on-critical-container: "#68000C"
  warning: "#E8A323"
  on-warning: "#281800"
  warning-container: "#FFEEDB"
  on-warning-container: "#442C00"
  success: "#16A36A"
  on-success: "#002111"
  success-text: "#005232"
  success-container: "#C0FFD7"
  on-success-container: "#003921"
  info: "#2876CC"
  on-info: "#FFFFFF"
  info-container: "#EBF1FF"
  on-info-container: "#00315F"
```

## Typography

SafeZone pairs **Manrope** for headings and high-impact emergency banners with **Inter** for dense operational copy, form labels, and status metadata. **Source Code Pro** is used for incident reference numbers (`SZ-2026-0418`), timestamps, and zone codes so characters remain distinct at a glance. All numeric metrics and timestamps use `tabular-nums`.

```yaml
typography:
  display-lg:
    fontFamily: "Manrope"
    fontSize: 36px
    fontWeight: 800
    lineHeight: 42px
    letterSpacing: -0.5px
  display-lg-mobile:
    fontFamily: "Manrope"
    fontSize: 28px
    fontWeight: 800
    lineHeight: 34px
    letterSpacing: -0.4px
  headline-lg:
    fontFamily: "Manrope"
    fontSize: 24px
    fontWeight: 700
    lineHeight: 30px
    letterSpacing: -0.25px
  headline-md:
    fontFamily: "Manrope"
    fontSize: 20px
    fontWeight: 700
    lineHeight: 26px
    letterSpacing: -0.15px
  title-lg:
    fontFamily: "Manrope"
    fontSize: 18px
    fontWeight: 700
    lineHeight: 24px
    letterSpacing: 0px
  title-md:
    fontFamily: "Inter"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 22px
    letterSpacing: 0px
  body-lg:
    fontFamily: "Inter"
    fontSize: 16px
    fontWeight: 400
    lineHeight: 24px
    letterSpacing: 0px
  body-md:
    fontFamily: "Inter"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0px
  label-lg:
    fontFamily: "Inter"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0.1px
  label-md:
    fontFamily: "Inter"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 16px
    letterSpacing: 0.2px
  label-sm:
    fontFamily: "Inter"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 14px
    letterSpacing: 0.3px
  mono-md:
    fontFamily: "Source Code Pro"
    fontSize: 13px
    fontWeight: 600
    lineHeight: 18px
    letterSpacing: 0px
```

## Layout & Spacing

Mobile screens use a single-column **Fluid Grid** (`390px` base width) with `16px` horizontal page margins and `12px`–`16px` vertical gaps between cards. Touch targets for primary actions and gloved-hand operation are at least `48px` tall (`56px`+ for primary reporting and emergency acknowledgment buttons).

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 12px
  gutter-lg: 16px
  gutter-xl: 24px
  section: 24px
  page-margin: 16px
```

## Elevation & Depth

Hierarchy is achieved through **tonal layering** and **crisp 1px hairline borders** (`outline-variant` `#DFE3E8`) rather than heavy drop shadows. White cards (`#FFFFFF`) sit cleanly on the `#F4F6F8` background. Floating bottom navigation bars and sticky action footers use a subtle 1px top border and a minimal ambient shadow for separation.

## Shapes

Corners are structured and dependable—rounded enough to feel modern and approachable, never pill-soft on containers. Cards use `12px` (`md`) or `16px` (`lg`), buttons and inputs use `10px` (`DEFAULT` / `md`), and status badges use `6px` (`sm`) or `full` pills for compact indicators.

```yaml
rounded:
  sm: 6px
  DEFAULT: 10px
  md: 12px
  lg: 16px
  xl: 20px
  full: 9999px
```

## Motion & Micro-interaction

Motion is crisp, fast, and purposeful. No decorative loops or bouncing elements. Only critical emergency alerts may use a subtle, high-contrast status indicator; standard UI transitions complete in `100ms`–`200ms` on `transform` and `opacity`.

```yaml
motion:
  state-change:
    duration: 100ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 200ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-exit:
    duration: 150ms
    delay: 0ms
    timingFunction: cubic-bezier(0.3, 0, 1, 1)
```

## Voice & Content Strategy

- **Tone of voice:** Direct, calm, and operational. Never alarmist in routine flows; unmistakable and action-oriented in emergencies.
- **Capitalisation:** Sentence case for all headings, labels, and button actions; ALL CAPS reserved exclusively for `CRITICAL ALERT` emergency headers and severity tags (`LOW`, `HIGH`, `CRITICAL`).
- **Button labels:** Action-oriented verbs (`Report Incident`, `Submit Incident`, `Acknowledge Alert`, `Scan Zone QR`).
- **Numbers & dates:** 24-hour or clear AM/PM timestamps (`14:22` or `2:22 PM`), ISO-style or structured incident IDs (`INC-2026-0418`), and explicit location breadcrumbs (`Building A • Floor 2 • Production • Zone 04`).

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Badge** → `@components/badge.html` — `badge-numeric`, `badge-dot`
- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Input Field** → `@components/input-field.html` — `input-field-text`, `input-field-icon`
- **Typography** → `@components/typography.html` — `typography-display`, `typography-body`, `typography-label`
