---
name: Upflow
description: A quiet board where the only color is the state of the team's pull requests.
colors:
  ink: 'oklch(0.145 0 0)'
  ink-strong: 'oklch(0.205 0 0)'
  paper: 'oklch(1 0 0)'
  paper-raised: 'oklch(0.985 0 0)'
  wash: 'oklch(0.97 0 0)'
  graphite: 'oklch(0.54 0 0)'
  hairline: 'oklch(0.922 0 0)'
  alarm-red: 'oklch(0.577 0.245 27.325)'
  age-fresh: 'oklch(0.623 0.214 259.815)'
  age-settling: 'oklch(0.696 0.17 162.48)'
  age-waiting: 'oklch(0.769 0.188 70.08)'
  age-stalled: 'oklch(0.637 0.237 25.331)'
  age-stuck: 'oklch(0.627 0.265 303.9)'
  age-abandoned: 'oklch(0.269 0 0)'
  size-xs: 'oklch(0.704 0.04 256.788)'
typography:
  headline:
    fontFamily: 'ui-sans-serif, system-ui, sans-serif'
    fontSize: '1.5rem'
    fontWeight: 700
    lineHeight: 1.33
    letterSpacing: '-0.025em'
  metric:
    fontFamily: 'ui-sans-serif, system-ui, sans-serif'
    fontSize: '1.875rem'
    fontWeight: 700
    lineHeight: 1.2
  body:
    fontFamily: 'ui-sans-serif, system-ui, sans-serif'
    fontSize: '0.875rem'
    fontWeight: 400
    lineHeight: 1.43
  label:
    fontFamily: 'ui-sans-serif, system-ui, sans-serif'
    fontSize: '0.75rem'
    fontWeight: 400
    lineHeight: 1.33
  overline:
    fontFamily: 'ui-sans-serif, system-ui, sans-serif'
    fontSize: '10px'
    fontWeight: 600
    letterSpacing: '0.025em'
rounded:
  sm: '6px'
  md: '8px'
  lg: '10px'
  xl: '14px'
  full: '9999px'
spacing:
  '1': '4px'
  '2': '8px'
  '4': '16px'
  '6': '24px'
components:
  button-default:
    backgroundColor: '{colors.ink-strong}'
    textColor: '{colors.paper-raised}'
    rounded: '{rounded.md}'
    height: '36px'
    padding: '8px 16px'
  button-outline-sm:
    backgroundColor: '{colors.paper}'
    textColor: '{colors.ink}'
    rounded: '{rounded.md}'
    height: '32px'
    padding: '0 12px'
  button-outline-sm-hover:
    backgroundColor: '{colors.wash}'
  stat-card:
    backgroundColor: '{colors.paper}'
    textColor: '{colors.ink}'
    rounded: '{rounded.lg}'
    padding: '16px'
  pr-block:
    rounded: '{rounded.full}'
    size: '20px'
---

# Design System: Upflow

## Overview

**Creative North Star: "The Flow Board"**

Upflow is a board a team gathers around. The surface is black, white and gray, close to unstyled, so that the only color on screen is the state of the work: how long a PR has been open, how big it is, whether it is waiting on someone. A manager, a developer and a consultant should be able to look at the same screen and point at the same red dot.

The system is dense and calm. Lists, rows of small round blocks, a few stat cards, and plain headings carry everything. There is no decorative imagery, gradient or brand illustration; the incumbent UI is shadcn/ui (new-york, neutral base) on Tailwind v4, and new screens extend it rather than restyle it.

A brand accent color is wanted but not yet chosen. Until it is, nothing on the surface uses color for identity.

**Key Characteristics:**

- Monochrome chrome, chromatic data.
- System sans at small sizes; hierarchy from weight and size, not color.
- Flat surfaces separated by hairline borders.
- Round blocks as the unit of work: one block is one PR.
- Every hidden or filtered item is counted and stated on screen.

## Colors

A neutral grayscale shell with a fixed set of data colors whose meaning never changes from screen to screen.

### Primary

- **Ink Strong** (`ink-strong`): the default button fill and the strongest text. Used for actions, never for decoration.

### Neutral

- **Ink** (`ink`): body and heading text.
- **Paper** (`paper`): page, card and popover background.
- **Paper Raised** (`paper-raised`): the sidebar surface and text on dark fills.
- **Wash** (`wash`): hover fill for outline and ghost buttons, muted and secondary surfaces.
- **Graphite** (`graphite`): secondary text such as descriptions, counts and legends. Dark enough for 4.5:1 on Paper, Paper Raised and Wash; use it at full strength, never at reduced opacity (`/70`).
- **Hairline** (`hairline`): every border and divider, and input strokes.
- **Focus** (`--ring`, Ink): the focus outline. See Components > Focus.
- **Alarm Red** (`alarm-red`): destructive actions and errors only.

### Data colors

These are semantic, not decorative. Each one always means the same thing.

- **PR age:** Fresh blue (`age-fresh`, under 1 day) → Settling green (`age-settling`, 1–3 days) → Waiting amber (`age-waiting`, 3–7 days) → Stalled red (`age-stalled`, 7–14 days) → Stuck purple (`age-stuck`, 14–30 days) → Abandoned near-black (`age-abandoned`, 31 days or more; light gray in dark mode so it stays visible). The scale is defined once, in `AGE_THRESHOLDS` (`app/routes/$orgSlug/+components/pr-block.tsx`), and charts take their colors from it.
- **PR size:** XS slate (`size-xs`), S green, M blue, L amber, XL red. Size reuses the age hues on purpose, so a viewer switches between the Age and Size views with a toggle rather than reading both at once. The size badge uses the block's own fill (slate 400, the 500 shades for the rest) with ink text (`text-neutral-950`), at least 5:1.
- **Review status:** approved reads green (emerald 700), changes requested and unassigned read amber (amber 700), and in-review stays gray.
- **Cycle Time stages:** Coding → Pickup → Review → Deploy is one cool-neutral ramp (`--stage-coding` … `--stage-deploy` in `globals.css`, dark to light in light mode, reversed in dark mode). Stages carry no hue of their own, so a stage never reads as an age (orange "Review" used to look like "Stalled"). Neutral analysis charts (review queue, WIP) draw from the same ramp; only an over-the-limit bar turns Alarm red.
- **Cycle Time focus stage:** the page highlights the stage taking the largest share of the time shown (`dominantStage`, at least 30%): it turns ink (`--stage-focus`) and the other stages step back to a light ramp (`--stage-muted-*`), through CSS variables set on the page wrapper. The bottleneck is whatever the data says, never a fixed stage, and the Bottleneck Mix legend names it in words ("Largest") so color is not the only cue.
- **Activity on the member page:** created / merged / reviewed / closed are told apart by Lucide icons in Graphite, not by blue/green/purple dots, because those hues already mean age on the same page.
- **Unknown:** gray (gray 300) when a size or age cannot be computed.
- **Data color as text:** when a data hue colors text or a mark (a holiday, a ✓ inside a block), pick the shade that meets contrast on Paper: small text needs 4.5:1, so emerald and amber use 700 (their 600 reads 3.8 and 3.2:1) and red and blue use 600; an icon or large text needs 3:1, which every 600 meets. Use 400 in dark mode, and 700/300 on a faint fill. The 500 shades are for fills only. A value printed on or above a chart bar is Ink, not the bar's fill.
- **Links are not a data color.** A link is Ink: a link that stands alone (a PR title in a list) underlines on hover and focus, a link inside a sentence is always underlined. Blue already means a fresh PR and size M, so a blue link reads as one of those.

### Named Rules

**The Color Means Data Rule.** Chrome (buttons, headings, navigation, cards) stays in the neutral ramp. A hue on screen must answer "what state is this PR in?" If it doesn't, it is gray.

**The Accent Is Undecided Rule.** A single brand accent is planned but not chosen. Do not introduce one inside a feature; propose it as its own change.

## Typography

**Display Font:** none (no web font is loaded)
**Body Font:** the platform sans (`ui-sans-serif, system-ui, sans-serif`), which is Hiragino or Noto Sans JP for Japanese names on the clients' machines.

**Character:** native and unbranded. Japanese member names and UI copy in either language sit in the same line without a font switch.

### Hierarchy

- **Headline** (700, 24px, tracking -0.025em): page titles such as "Review Stacks" and "Cycle Time". One per page.
- **Metric** (700, 30px): the number in a stat card.
- **Body** (400, 14px): most UI text, table cells and menu items. Page descriptions use the same size in Graphite.
- **Label** (400, 12px): legends, captions, popover detail and button text in the small size.
- **Overline** (600, 10px, uppercase, tracking 0.025em): section labels inside popovers ("Reviewers").

### Named Rules

**The Numbers Align Rule.** Counts that change or sit in a column use tabular figures (`tabular-nums`), so a count of 8 and a count of 23 line up.

**The One Unit Rule.** Durations shown together on a screen share one unit, picked by the largest of them (days once any reaches a day, then hours, then minutes), so the same PR never reads 0.7d on a desktop and 17.3h on a phone and a row never mixes h and d. Axis ticks are round steps in that unit. Write every duration through `formatDuration` (`app/libs/format-duration.ts`) with the screen's `durationUnitFor`.

## Layout

An inset sidebar on the left (a floating, rounded panel on `paper-raised`) and a single content column on the right. Each page opens with a page header: title and one-line description on the left, actions on the right (filters, the hidden-PRs menu, period pickers); the two wrap onto separate lines on narrow screens.

Spacing follows the existing rules:

- Inside a form field (label, input, error): 4px.
- Between form fields: 8px.
- Between page sections: 24px.
- Inside a section (title and description): 4px.

Review Stacks lays out two columns (Authored PRs and Review Queue) that stack into one on narrow screens. Rows are a person, a count, then a horizontal run of PR blocks with a dashed red line at the personal WIP limit.

## Elevation & Depth

Flat. Surfaces are separated by Hairline borders, not shadows. The outline button carries the barely visible `shadow-xs`; dropdowns and popovers use the library's default small shadow so they lift off the board while open. Nothing else casts a shadow.

### Named Rules

**The Hairline Over Shadow Rule.** To separate two areas, draw a 1px Hairline border. Don't add a shadow to a card, row or section.

## Shapes

Gently rounded rectangles for containers and controls (8px base: 6px small, 8px medium, 10px large, 14px extra large). The one strong shape is the circle: PR blocks, avatars and legend swatches are fully round, so the eye reads circles as "work items" and rectangles as "interface".

## Components

### Buttons

- **Shape:** gently rounded (8px).
- **Default:** Ink Strong fill, Paper Raised text, 36px high.
- **Outline small:** the workhorse for page-header actions. Paper fill, Hairline border, 32px high, 14px text with a 14px Lucide icon on the left. Hover fills with Wash.
- **Ghost:** no border; Wash on hover. Used for icon-only actions such as delete.
- **Focus:** every focusable element shares one indicator, set once in `globals.css`: a 2px Ink outline drawn 2px outside the element, so it reaches at least 3:1 on Paper, Wash and the sidebar and never sits on the element's own fill. Components do not draw their own ring (`tests/structural/one-focus-indicator.test.ts`). The first Tab stop on every page is a "Skip to main content" link. Menus, selects and command lists move a Wash highlight between items; when the keyboard moves it, the highlighted item also gets the Ink outline, drawn 2px inside so the popup does not clip it. A pointer highlight stays Wash only.

### PR block (signature component)

- A circle, one per PR, filled with its age or size color. Draft PRs carry a small "D" badge; approved and changes-requested PRs carry a ✓ or ✗ mark inside.
- Unassigned PRs and some review states render as a ring (1.5px inset) with a faint 20% fill instead of a solid fill.
- Clicking a block opens a popover with the repo and number, size, title, `source → target` branch, author, age, review status and reviewers.
- On a touch screen (`pointer: coarse`) each block takes a 24px target: a 4px margin and a hit area 4px past the circle, so neighbouring targets do not overlap. With a mouse the row stays at its 16px blocks and 2px gaps.

### Stat card

- Hairline border, 10px radius, 16px padding, centered metric over a Graphite label. No fill, no shadow.
- Every screen uses the one `StatCard` (`app/components/stat-card.tsx`); there is no second card style for KPIs or summaries.
- On phones the three cards stay in one row: metric `text-2xl`, label `text-xs` balanced, padding 12px.
- The change against the previous period is an arrow plus the signed value. Green or red only where up or down is good or bad (durations, rates); a count of PRs stays Graphite. Rate changes are in `pt`.
- What the change is measured against, or why there is none, is written once under the row of cards, never repeated in each card.

### Hidden-PRs menu

- An outline-small button reading "N PRs hidden" with a filter icon, opening a checkbox list of reasons with right-aligned tabular counts, then "Show all PRs" and, for admins, "Manage filters…". It keeps its label while the viewer has shown something hidden by default, so they can undo it.
- With nothing hidden it never claims "No PRs hidden": it shrinks to the bare filter icon while something could still be hidden (drafts on Review Stacks), and disappears otherwise.

### Navigation

- Inset sidebar grouped under small Graphite group labels (Workload, Throughput, Analysis, Management; in Japanese 作業負荷, Throughput, 分析, 管理). Items are a Lucide icon and a 14px label; the active item gets a Wash fill. On narrow screens the sidebar collapses to icons or a drawer.

## Do's and Don'ts

### Do:

- **Do** keep chrome in the neutral ramp and let only data carry hue (The Color Means Data Rule).
- **Do** reuse the age and size scales exactly as defined, with the same thresholds, wherever PR age or size appears.
- **Do** use Lucide icons at 14–16px; the filter icon (`list-filter`) marks filtering controls.
- **Dark mode is out of scope** until a toggle is planned: nothing in `app/` sets `.dark`, so no user sees it. Existing `dark:` variants stay, and new work does not have to add or check them.
- **Do** add UI copy to both `messages/en.json` and `messages/ja.json` and use it through `m.<key>()`; never hard-code it in a component.
- **Do** show counts with `tabular-nums` and say how many items are hidden and why.
- **Do** give hover-only feedback a keyboard equivalent (focus), and add `motion-reduce:` to any transition that moves or scales.

### Don't:

- **Don't** introduce a brand accent, gradient or decorative color inside a feature.
- **Don't** give a new meaning to an existing data color (for example, using red for "selected").
- **Don't** add shadows to cards, rows or sections.
- **Don't** use emoji or text glyphs as new icons; the existing ✓ ✗ 💬 ⏳ marks are legacy, not a pattern to extend.
- **Don't** leave a screen half translated: a new string needs both languages. Product names (Review Stacks) are the exception.
