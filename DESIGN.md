---
name: Network Engineer CTF
description: Approved Phase 1 Precise Network Workspace foundation
colors:
  light-canvas: "#f5f6f4"
  light-surface: "#fff"
  light-raised: "#f0f3ed"
  light-rail: "#eef1eb"
  light-text: "#20251e"
  light-muted: "#596252"
  light-subtle: "#65705e"
  light-border: "#d8ded3"
  light-control-border: "#899282"
  light-accent: "#416e19"
  light-accent-hover: "#365b15"
  light-on-accent: "#fff"
  light-selection: "#e0ecd4"
  light-track: "#e3e8de"
  light-success: "#2f6b39"
  light-danger: "#a73845"
  dark-canvas: "#111214"
  dark-surface: "#181a1d"
  dark-raised: "#202328"
  dark-rail: "#151719"
  dark-text: "#edf0ec"
  dark-muted: "#a1a7a0"
  dark-subtle: "#959d94"
  dark-border: "#2b2e33"
  dark-control-border: "#677066"
  dark-accent: "#a3d65c"
  dark-accent-hover: "#b7e77b"
  dark-on-accent: "#142006"
  dark-selection: "#252f20"
  dark-track: "#2b2f32"
  dark-success: "#85c995"
  dark-danger: "#ed929b"
typography:
  headline:
    fontFamily: 'Inter,"Noto Sans Thai",ui-sans-serif,system-ui,sans-serif'
    fontSize: "26px"
    fontWeight: 600
    lineHeight: 1.5
  title:
    fontFamily: 'Inter,"Noto Sans Thai",ui-sans-serif,system-ui,sans-serif'
    fontSize: "20px"
    fontWeight: 600
    lineHeight: 1.65
  body:
    fontFamily: 'Inter,"Noto Sans Thai",ui-sans-serif,system-ui,sans-serif'
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.65
  label:
    fontFamily: 'Inter,"Noto Sans Thai",ui-sans-serif,system-ui,sans-serif'
    fontSize: "12px"
    fontWeight: 400
    lineHeight: 1.8
  control:
    fontFamily: 'Inter,"Noto Sans Thai",ui-sans-serif,system-ui,sans-serif'
    fontSize: "13px"
    fontWeight: 600
    lineHeight: 1.65
rounded:
  control: "7px"
  panel: "12px"
spacing:
  space-1: "4px"
  space-2: "8px"
  space-3: "12px"
  space-4: "16px"
  space-6: "24px"
  space-8: "32px"
  space-12: "48px"
components:
  button-primary:
    backgroundColor: "{colors.light-accent}"
    textColor: "{colors.light-on-accent}"
    rounded: "{rounded.control}"
    padding: "8px 14px"
  button-secondary:
    backgroundColor: "{colors.light-surface}"
    textColor: "{colors.light-text}"
    rounded: "{rounded.control}"
    padding: "8px 14px"
  button-quiet:
    backgroundColor: "transparent"
    textColor: "{colors.light-muted}"
    rounded: "{rounded.control}"
    padding: "8px 4px"
  navigation-active:
    backgroundColor: "{colors.light-selection}"
    textColor: "{colors.light-accent}"
    rounded: "{rounded.control}"
    padding: "10px 12px"
  search:
    backgroundColor: "{colors.light-surface}"
    textColor: "{colors.light-text}"
    rounded: "{rounded.control}"
    padding: "7px 10px"
  panel:
    backgroundColor: "{colors.light-surface}"
    textColor: "{colors.light-text}"
    rounded: "{rounded.panel}"
    padding: "24px"
---

# Design System: Network Engineer CTF

## Overview

**Creative North Star: "The Precise Network Workspace"**

The Precise Network Workspace uses charcoal and graphite dark surfaces, thin neutral divisions, restrained lime actions, and clear bilingual typography. The approved reference balance is 70% Linear and 30% Hack The Box. Light mode uses pale neutral surfaces and darker green actions.

This merged specification is authoritative for the approved Phase 1 learner chrome and dashboard only. Its implemented source is src/styles/workspace.css, imported after src/index.css by src/main.tsx. Namespaced ws roles preserve legacy ctf tokens and Learning, Mission, Competition, and Admin content layouts. src/styles/platform.css is not imported and is not the current foundation.

**Key Characteristics:**
- Readable Thai and English with a compact hierarchy.
- Flat surfaces, fine borders, and restrained lime emphasis.
- Scoped reusable controls with visible keyboard focus.
- Equivalent light and dark roles.

## Colors

### Primary
Restrained lime in dark mode and deep green in light mode identify primary actions, current navigation, and saved learning progress. Frontmatter light/dark pairs map directly to the corresponding --ws roles; component token examples use the default light theme.

### Neutral
Canvas frames the workspace; surface holds content; rail separates navigation; raised supports hover and avatar states. Text, muted, and subtle maintain hierarchy. Border divides content; control-border gives editable and actionable secondary controls stronger definition; selection and track support selected states and progress.

Success and danger are semantic state inks, not decorative accents.

**The Scope Rule.** Apply ws roles to learner chrome and dashboard. Legacy ctf roles and content page styling retain their current authority outside Phase 1.

## Typography

Inter with Noto Sans Thai and system sans fallbacks provides bilingual text. The frontmatter records the observed desktop hierarchy: headline, continuation title, body, metadata label, and control. Section titles use body size with weight 600; summary values use title size with weight 500 and tabular numerals. Continuation descriptions use line-height 1.85 and a 65ch maximum.

Below 768px headlines become 24px and continuation titles 18px. Below 640px continuation descriptions and heading support text become 13px. Keep natural wrapping for Thai. Existing technical fonts loaded in index.html do not establish a new dashboard display role.

## Layout

Use the named space-1/2/3/4/6/8/12 rhythm from workspace.css. The learner shell has a fixed rail (232px), utility header (minimum 64px), and content offset matching both. Main content has a 1760px maximum; the dashboard is constrained to 1240px. Desktop main padding is 32px with 48px below.

At widths below 1024px, navigation becomes a drawer (280px, capped at viewport minus 40px); the content rail offset disappears. Main padding becomes 24px with 40px below. Below 768px continuation and lower grids stack; statistics use two columns. Below 640px main padding becomes 20px 16px 40px and utility controls simplify. Page composition belongs in the surface brief.

## Elevation & Depth

Panels remain flat. Surface tones and one-pixel borders establish grouping. Only overlaid popovers use a shadow (0 12px 32px rgb(0 0 0 / .18)); the mobile drawer backdrop uses rgb(0 0 0 / .5).

## Shapes

Control and panel radii follow the frontmatter. Small exceptions stay local: avatar corners (8px), progress corners (3px), skeleton corners (4px). Avoid turning these exceptions into a competing radius scale.

## Components

Buttons have primary, secondary, and quiet variants, desktop minimum height 40px and mobile minimum height 44px. Primary uses accent/on-accent and accent-hover; secondary uses surface/text/control-border and raised hover; quiet uses muted ink and accent hover. Controls transition background, text, and border for 160ms ease. Reduced motion removes transitions and restores automatic scrolling.

Search uses a bordered surface, visible placeholder ink, accent caret, and an explicit label. Current navigation uses selection/accent with weight 600; other navigation uses muted ink and raised/text on hover. Navigation rows are at least 44px high.

Panels use surface, a thin border, and panel radius. Continue panels share a divided container. Learning progress is a 5px track with an accent fill and accessible bounded values. Feedback uses status or alert semantics; error headings use danger. Loading skeletons are static.

All scoped buttons, links, and inputs use an accent focus outline (2px, offset 3px). The drawer traps focus, closes with Escape, and returns focus to its trigger. Popovers dismiss on Escape and restore trigger focus.

## Do's and Don'ts

### Do:
- **Do** use ws roles for Phase 1 chrome and dashboard, with matching theme substitutions.
- **Do** preserve Thai fallback coverage, meaningful status text, keyboard focus, and reduced motion.
- **Do** keep legacy content layouts and ctf tokens outside this approved phase.

### Don't:
- **Don't** introduce glow, random accents, oversized cards, or excessive rounding.
- **Don't** import the inactive platform stylesheet or infer a whole-app redesign from this foundation.
- **Don't** fabricate mission completion percentages or automatic Packet Tracer validation.
