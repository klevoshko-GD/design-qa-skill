# WCAG Rules Reference for Design QA

Quick reference for the WCAG 2.1/2.2 success criteria most commonly violated in responsive web UIs.
Use this during Issue Classification (Phase 8) to assign the correct rule ID and level to each finding.

---

## Perceivable

### 1.1.1 Non-text Content (A)
All non-text content has a text alternative.
- **Fails when**: `<img>` missing `alt`; icon buttons have no `aria-label`; decorative images not `alt=""`
- **How to detect**: `analyzeLayout()` broken image check; inspect icon-only buttons for aria-label

### 1.3.1 Info and Relationships (A)
Structure conveyed visually is also conveyed programmatically.
- **Fails when**: visual heading hierarchy not reflected in `<h1>–<h6>`; table-like layout uses `<div>` grid without ARIA roles; form labels not associated via `for`/`id` or `aria-labelledby`
- **How to detect**: heading order audit; form field inspection

### 1.3.3 Sensory Characteristics (A)
Instructions don't rely solely on shape, size, position, or sound.
- **Fails when**: "click the blue button on the right" — only works if vision is intact

### 1.3.4 Orientation (AA)
Content doesn't restrict to a single display orientation.
- **Fails when**: page is locked to portrait or landscape via CSS `@media (orientation)` or `screen.orientation.lock()`
- **Level**: AA
- **Severity**: Medium

### 1.4.1 Use of Color (A)
Color is not the only means of conveying information.
- **Fails when**: form error states shown only by red border with no icon or text; link text color is the only differentiator from body text

### 1.4.3 Contrast (Minimum) (AA)
Text has at least 4.5:1 contrast ratio (3:1 for large text ≥18pt/14pt bold).
- **Fails when**: light grey placeholder text; white text on light background; icon-only controls with insufficient contrast
- **How to detect**: browser DevTools accessibility panel; `getComputedStyle` color check

### 1.4.4 Resize Text (AA)
Text can be resized up to 200% without loss of content or functionality.
- **Fails when**: fixed `px` font sizes that don't scale with browser zoom; overflow hidden on containers

### 1.4.10 Reflow (AA) ⭐ Key for responsive QA
Content can be presented without two-dimensional scrolling at 320px CSS width (400% zoom at 1280px viewport).
- **Fails when**: horizontal scroll bar appears at mobile widths; content overflows viewport; two-column layout forces horizontal scroll
- **How to detect**: `metrics.hScroll === true` from `analyzeLayout()`; `scrollWidth > clientWidth + 5`
- **Level**: AA
- **Severity**: Critical

### 1.4.11 Non-text Contrast (AA)
UI components and graphical objects have at least 3:1 contrast ratio against adjacent colors.
- **Fails when**: icon buttons with low-contrast icons; form field borders too subtle to distinguish from background

### 1.4.12 Text Spacing (AA)
No loss of content when line-height ≥ 1.5, letter-spacing ≥ 0.12em, word-spacing ≥ 0.16em.
- **Fails when**: fixed-height containers clip text when spacing is increased

### 1.4.13 Content on Hover or Focus (AA)
Tooltip/popover content is persistent, dismissible, and hoverable.
- **Fails when**: tooltips disappear when pointer moves toward them; can't be dismissed without moving pointer

---

## Operable

### 2.1.1 Keyboard (A)
All functionality is operable via keyboard.
- **Fails when**: custom dropdowns not keyboard navigable; modal traps focus or doesn't return focus on close; drag-only interactions

### 2.1.2 No Keyboard Trap (A)
Keyboard focus is never locked inside a component.
- **Fails when**: modal or drawer doesn't allow Escape to close; custom widget swallows Tab key

### 2.4.3 Focus Order (A)
Focus moves in a logical, meaningful order.
- **Fails when**: visual order doesn't match DOM order after CSS reorder (e.g., flexbox `order` property); sidebar appears after content in DOM but visually before it

### 2.4.4 Link Purpose (A)
Link purpose is clear from link text or context.
- **Fails when**: multiple "Learn more" or "View" links with identical text but different destinations; icon-only links with no aria-label

### 2.4.7 Focus Visible (AA)
Keyboard focus indicator is visible.
- **Fails when**: `outline: none` / `outline: 0` on interactive elements without custom focus styles; focus ring invisible on dark backgrounds

### 2.5.3 Label in Name (A)
For components with visible text label, accessible name contains that text.
- **Fails when**: `aria-label="Close menu"` on a button that says "Cancel"; screen reader reads different text than what's visible

### 2.5.5 Target Size (AA) ⭐ Key for touch QA
Interactive targets are at least 44×44 CSS pixels.
- **Fails when**: buttons, links, icons rendered smaller than 44px in either dimension
- **How to detect**: `metrics.smallTargets` array from `analyzeLayout()` — any `w < 44 || h < 44`
- **Level**: AA (WCAG 2.1) / enhanced in WCAG 2.2
- **Severity**: Critical on mobile, High on tablet

### 2.5.8 Target Size (Minimum) (AA — WCAG 2.2)
Targets at least 24×24 CSS pixels, OR sufficient spacing to compensate.
- **Fails when**: targets below 24px with no offset spacing from adjacent targets
- **Note**: WCAG 2.2 update; stricter enforcement expected going forward

---

## Understandable

### 3.1.1 Language of Page (A)
Page language is programmatically set.
- **Fails when**: `<html>` missing `lang` attribute or it's incorrect

### 3.2.1 On Focus (A)
Receiving focus doesn't trigger unexpected context change.
- **Fails when**: focusing a form field submits a form; focusing triggers navigation

### 3.2.2 On Input (A)
Changing a UI component doesn't cause unexpected context change.
- **Fails when**: selecting a radio button navigates to another page without warning

### 3.3.1 Error Identification (A)
Form errors are identified in text.
- **Fails when**: validation errors shown only via color change (red border) without text description

### 3.3.2 Labels or Instructions (A)
Form inputs have labels or instructions.
- **Fails when**: placeholder-only labels disappear on input; required fields have no indicator

---

## Robust

### 4.1.2 Name, Role, Value (A)
All UI components have name, role, and state accessible to assistive technologies.
- **Fails when**: custom `<div>` button missing `role="button"`; toggle button missing `aria-pressed`; modal missing `role="dialog"` and `aria-modal="true"`

### 4.1.3 Status Messages (AA)
Status messages are programmatically determinable without receiving focus.
- **Fails when**: success/error toast notifications have no `role="status"` or `aria-live` region

---

## Platform-Specific Guidelines (Non-WCAG)

### Apple Human Interface Guidelines — Touch Targets
Minimum **44×44 pt** for all interactive controls on iOS.
- Equivalent to WCAG 2.5.5 but Apple's standard predates WCAG 2.1
- Reference: developer.apple.com/design/human-interface-guidelines/buttons

### Material Design — Touch Targets
Minimum **48×48 dp** for all interactive elements on Android.
- Slightly more generous than Apple HIG
- Reference: m3.material.io/foundations/accessible-design/accessibility-basics

### Nielsen's 10 Usability Heuristics
When WCAG doesn't apply but UX is broken:
- **#1 Visibility of System Status**: loading states, progress indicators
- **#4 Consistency and Standards**: same interaction pattern across all sections
- **#6 Recognition over Recall**: sidebar nav always visible vs. hidden behind hamburger on mobile
- **#7 Flexibility and Efficiency**: power users vs. first-time users
- **#8 Aesthetic and Minimalist Design**: visual noise, information density

---

## Rule-to-Severity Mapping

| WCAG Criterion | Level | Default Severity | Notes |
|---|---|---|---|
| 1.4.10 Reflow | AA | Critical | Horizontal scroll = major UX failure |
| 2.5.5 Target Size | AA | Critical (mobile) | Untappable = unusable |
| 1.4.3 Contrast | AA | High | Readability at risk |
| 2.4.7 Focus Visible | AA | High | Keyboard users blocked |
| 4.1.2 Name, Role, Value | A | High | Screen readers broken |
| 1.3.4 Orientation | AA | Medium | Functional but restricted |
| 2.1.1 Keyboard | A | High | Keyboard navigation broken |
| 1.1.1 Non-text Content | A | Medium | Missing context for AT users |
| 3.3.1 Error Identification | A | Medium | Form errors unclear |
| Platform HIG violations | N/A | Medium | Brand/platform consistency |
| Nielsen heuristic violations | N/A | Low–Medium | UX quality |
