# Issue Taxonomy for Design QA

Use this taxonomy during Issue Classification (Phase 8) to assign a consistent **category**, **severity**, and **priority** to every finding.

---

## Severity Levels

### Critical 🔴
The feature is **broken or unusable** for a significant user group on at least one breakpoint.
- Horizontal scroll prevents access to content
- Interactive element cannot be tapped (below 24px)
- Page content not reachable / overflows off screen
- Auth flow breaks; user cannot log in
- Key CTA completely hidden on mobile

**SLA expectation**: Fix before next release. Block ship if discovered in QA.

---

### High 🟠
The feature is **significantly degraded** — users can work around it, but the experience is noticeably broken.
- Touch targets below 44px (tapable but frustrating; misfire rate high)
- Sidebar/nav not collapsed on mobile — pushes main content off screen
- Text truncated in primary content areas
- Broken images in product listings or hero areas
- Layout overlap or z-index collision
- Missing keyboard focus ring on interactive elements

**SLA expectation**: Fix in current sprint or next sprint.

---

### Medium 🟡
The feature **works but violates design system or accessibility standards**.
- Missing responsive variant (e.g., desktop-only layout not adapted for tablet)
- Text or icon contrast below WCAG AA ratio
- Spacing/padding inconsistent with design tokens
- Button sizes below 44px but element is not a primary CTA
- Loading state absent (spinner, skeleton)
- Placeholder text disappears on focus — no persistent label

**SLA expectation**: Fix within 2 sprints; track on design debt board.

---

### Low 🟢
**Cosmetic or minor** issue — doesn't affect functionality or accessibility.
- Pixel misalignment (< 4px off)
- Inconsistent border-radius or shadow
- Font weight subtly different from Figma spec
- Icon size 1–2px off design token
- Animation timing slightly off

**SLA expectation**: Batch fix in a polish sprint; log in Figma annotations.

---

## Categories

### Layout
Issues with how elements are positioned, sized, or flow at a given breakpoint.
- Horizontal overflow / scroll
- Sidebar not collapsing on mobile
- Two-column layout not stacking to single column
- Fixed-width element breaking fluid layout
- Content overlapping due to `position: absolute` at small widths

**Detection**: `analyzeLayout()` → `hScroll`, `overflow[]`

---

### Touch / Interaction Target
Interactive elements that are too small or too close together for reliable touch input.
- Buttons below 44×44px
- Links below 44×44px
- Tap targets with less than 8px spacing between adjacent targets
- Icon-only controls without sufficient hit area

**Detection**: `analyzeLayout()` → `smallTargets[]`

**Rules**: WCAG 2.5.5 (AA), WCAG 2.5.8 (AA 2.2), Apple HIG 44pt, Material 48dp

---

### Typography
Text rendering, sizing, or truncation issues.
- Text clipped by overflow:hidden container
- `text-overflow: ellipsis` on primary content
- Line-height or letter-spacing too tight for readability
- Font size below 16px on mobile (triggers iOS zoom)
- Heading hierarchy skipped (h1 → h3 without h2)

**Detection**: `analyzeLayout()` → `truncated[]`

---

### Images & Media
Visual assets that fail to render or render incorrectly.
- Broken images (`naturalWidth === 0`)
- Missing `alt` text on informational images
- Images not scaling responsively (`width: 100%` missing)
- Images pixelated due to wrong resolution
- Video without captions

**Detection**: `analyzeLayout()` → `broken[]`

---

### Accessibility (A11y)
Issues that prevent or degrade use by assistive technology or keyboard navigation.
- Missing `aria-label` on icon buttons
- Focus not visible on interactive elements
- Missing `role` on custom interactive components
- Color-only state indication (error/success)
- Missing `lang` attribute on `<html>`
- Form inputs not associated with labels

**Rules**: WCAG 1.1.1, 1.4.3, 2.1.1, 2.4.7, 3.3.1, 4.1.2

---

### Design Consistency
Visual deviations from the design system or cross-section inconsistency.
- Component variant used differs from Figma spec
- Color token mismatch (e.g., hardcoded `#333` instead of `text-foreground` token)
- Spacing not from design token scale
- Iconography inconsistent (mix of icon styles)
- Button label case inconsistent (Title Case vs. Sentence case)

**Rules**: Nielsen #4 (Consistency and Standards)

---

### Navigation & Information Architecture
How users move through sections and understand their location.
- Active page not indicated in nav
- Breadcrumb missing on deep pages
- Back button missing on mobile drill-down
- Sidebar always visible on mobile (no collapse mechanism)
- Navigation labels ambiguous

**Rules**: Nielsen #1 (Visibility of System Status), #6 (Recognition over Recall)

---

### Forms & Input
Data entry experience issues.
- Placeholder used as sole label
- Required field indicator missing
- Error messages missing or unclear
- Autofill attributes absent (`autocomplete`)
- Mobile keyboard type wrong for input (e.g., text keyboard for phone field)

**Rules**: WCAG 3.3.1, 3.3.2, 1.3.5

---

### Performance & Loading State
Perceived performance issues visible during QA.
- No loading skeleton / spinner during data fetch
- Images not lazy-loaded (all images load on page open)
- CLS (content layout shift) — elements jumping after initial paint

---

### Design Gap
Cases where no design spec exists for the captured breakpoint — the issue traces back to Figma, not the code.
- Mobile frame missing in Figma component or flow
- Tablet breakpoint not designed
- Interaction state (hover, active, error) not specified

**Action**: Flag to design team. Create Figma issue ticket. Developers cannot fix what wasn't designed.

---

## Priority Matrix

| Severity | Category | Priority |
|---|---|---|
| Critical | Any | P0 — Fix immediately |
| High | Layout / Touch | P1 — Fix this sprint |
| High | A11y / Navigation | P1 — Fix this sprint |
| Medium | Layout / Touch | P2 — Fix next sprint |
| Medium | Design Consistency | P2 — Fix next sprint |
| Medium | Design Gap | P2 — Design ticket required |
| Low | Any | P3 — Polish sprint |

---

## Issue Record Template

When documenting an issue in the DOCX report or ticket system, include:

```
ID:           DQA-XXX
Title:        Short imperative description (e.g., "Sidebar not collapsed on mobile")
Category:     Layout | Touch | Typography | Images | A11y | Design Consistency | Navigation | Forms | Design Gap
Severity:     Critical | High | Medium | Low
Priority:     P0 | P1 | P2 | P3
Affected:     [Section name] @ [breakpoint(s)]
Rules Broken: WCAG X.X.X (Level), Platform HIG, Nielsen #X
Description:  2–3 sentences describing what happens vs. what should happen
Root Cause:   [file path:line] or "Design Gap — no mobile frame in Figma"
Fix:          Specific code change or design action required
```

---

## Figma-Specific Tags

When cross-referencing with Figma, add:

- `FIGMA-BUG` — the issue exists in the Figma component at the wrong spec value (e.g., button height 36px in design system)
- `FIGMA-GAP` — the Figma file has no frame for this breakpoint; designers must create spec
- `FIGMA-MATCH` — code correctly implements the Figma spec (even if spec itself is wrong)
- `CODE-DIVERGE` — code diverges from Figma spec (could be intentional improvement or oversight)
