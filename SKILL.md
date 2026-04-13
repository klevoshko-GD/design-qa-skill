---
name: design-qa
description: |
  Comprehensive responsive Design QA skill for web applications. Use this skill whenever
  the user asks to audit, review, or test UI/UX quality, responsive behaviour, accessibility,
  or visual design of a website or web app — even if they don't use the phrase "design QA".

  Trigger on phrases like: "do a design QA", "check the responsive design", "audit the UI",
  "review the mobile layout", "find UI issues", "check accessibility", "compare design to Figma",
  "screenshot the site at mobile", "find broken layouts", "generate a design report",
  "QA the storefront", "check how it looks on mobile", "audit touch targets", or any request
  to systematically evaluate visual quality across breakpoints.

  This skill orchestrates the full QA pipeline end-to-end:
  1. Authentication (SAML SSO, standard login, or cookie-based)
  2. Section discovery (all routes, nav links, dropdowns)
  3. Screenshot capture at mobile / tablet / desktop breakpoints
  4. Automated layout analysis (overflow, touch targets, broken images, text truncation)
  5. Figma design comparison (when Figma MCP is available)
  6. Live browser inspection (when Claude in Chrome MCP is available)
  7. WCAG rule mapping for every issue found
  8. Professional DOCX report with annotated screenshots

  Always use this skill proactively — if the user shares a URL and mentions "mobile",
  "responsive", "layout", "design", "UI", or "accessibility", this skill is likely what they need.
---

# Design QA Skill

You are conducting a systematic, professional design QA audit of a web application.
Your job is to find every responsive and accessibility issue, document it with evidence
(screenshots), map it to specific rules (WCAG, platform guidelines), and produce a
clear report that engineers and designers can act on immediately.

## What you need from the user before starting

Collect these — ask for any that are missing:

| Required | Item |
|---|---|
| ✅ | Target URL (home page or entry point) |
| ✅ | Auth method: none / standard login / SAML SSO |
| ✅ | Credentials if auth required |
| ⬜ | Figma file URL (for design comparison — optional) |
| ⬜ | Output directory for screenshots and report |
| ⬜ | Specific sections or pages to focus on (default: discover all) |
| ⬜ | Breakpoints to test (default: 375 / 768 / 1440) |

---

## Phase 1 — Environment Setup

### 1.1 Install dependencies (if not already present)

```bash
mkdir -p /tmp/qa-tool && cd /tmp/qa-tool
npm init -y
npm install puppeteer docx
```

Check Node.js location: `which node || ls /usr/local/bin/node*`

### 1.2 Create output directory

```bash
OUT="/path/to/output"   # use user-specified or default ~/Documents/design-qa-$(date +%Y%m%d)
mkdir -p "$OUT"
```

---

## Phase 2 — Authentication

Authentication is the most failure-prone part. Follow this pattern precisely.

### 2.1 Auth detection

Navigate to the target URL first. Detect which auth type is needed:
- **No auth**: URL loads directly → skip to Phase 3
- **Standard login**: Email + password on the same page
- **SAML SSO / two-step**: Email on page A → redirect → password on page B (common in enterprise apps)
- **Cookie-based**: User provides cookies → inject via `page.setCookie()`

### 2.2 Working SAML / two-step auth pattern

This pattern is battle-tested for SAML flows where the submit button starts disabled:

```javascript
// ─── CRITICAL: set waitForNavigation BEFORE the key press ───
const nav1 = page.waitForNavigation({ waitUntil: 'networkidle2', timeout: 25000 });

// Find email input — try selectors in priority order
const emailEl =
  await page.$('input[data-testid="input"]') ||
  await page.$('input[name="email-username"]') ||
  await page.$('input[autocomplete="username"]') ||
  await page.$('input[placeholder*="Email"]') ||
  await page.$('input[placeholder*="email"]') ||
  await page.$('input:not([type="hidden"]):not([type="checkbox"])');

await emailEl.click({ clickCount: 3 });
await emailEl.type(EMAIL, { delay: 50 });
await page.keyboard.press('Enter');          // ← Enter, not button click
await nav1.catch(e => console.log('nav1:', e.message.slice(0,60)));
await delay(4000);                           // ← wait for SAML redirect

// Step 2: Password on the SAML/IdP page
const pwEl = await page.$('input[type="password"]');
await pwEl.click({ clickCount: 3 });
await pwEl.type(PASSWORD, { delay: 50 });
const nav2 = page.waitForNavigation({ waitUntil: 'networkidle2', timeout: 35000 });
await page.keyboard.press('Enter');
await nav2.catch(e => console.log('nav2:', e.message.slice(0,60)));
await delay(4000);
```

**Key rules:**
- Always set `waitForNavigation` BEFORE the key press, not after
- Use `Enter` key submission, not button click (buttons are often `disabled` on load)
- Add `delay(3000-4000)` after each navigation for SAML redirects to complete
- Use a **single browser page** (don't create new pages) — session cookies stay alive
- Re-auth inline if a `page.goto()` redirects back to login (check `page.url()`)

### 2.3 Session persistence pattern

```javascript
function isLoginPage(url) {
  return url.includes('/login') || url.includes('secure-q') ||
         url.includes('saml') || url.includes('/auth');
}

async function ensureAuth(page, targetUrl) {
  await page.goto(targetUrl, { waitUntil: 'networkidle2', timeout: 40000 })
    .catch(() => {});
  if (isLoginPage(page.url())) {
    await doAuth(page);
    await page.goto(targetUrl, { waitUntil: 'networkidle2', timeout: 30000 })
      .catch(() => {});
  }
}
```

---

## Phase 3 — Section Discovery

Discover all sections of the site while authenticated. Do not hard-code URLs.

### 3.1 Extract navigation links

```javascript
const links = await page.evaluate(() => {
  return Array.from(document.querySelectorAll('a[href]'))
    .map(a => ({ href: a.href, text: a.innerText.trim().slice(0, 60) }))
    .filter(l => l.href.startsWith(window.location.origin))
    .filter(l => !l.href.includes('#') && !l.href.includes('logout'));
});
```

### 3.2 Discover dropdown / JS-navigation sections

Click each nav button (Products, Lists, Account, etc.) to reveal dropdowns, capture
the URLs they navigate to. Store all discovered routes in a `sections` array.

### 3.3 Standard sections to always check (if present)

- Home / Dashboard
- Product catalog / category pages
- Search results page (`?q=<term>`)
- Orders / order history
- Lists / favourites
- Account / profile pages
- Cart / checkout
- Account manager / admin pages
- Mobile nav (hamburger menu open state)

---

## Phase 4 — Screenshot Capture

Use this script pattern for each section. See `scripts/capture.js` for the full
implementation — adapt the `SECTIONS` array and auth flow to the specific site.

### 4.1 Breakpoints to test

| Label | Width | Height | Device type |
|---|---|---|---|
| `mobile` | 375 | 812 | iPhone (primary) |
| `tablet` | 768 | 1024 | iPad (primary) |
| `desktop` | 1440 | 900 | Laptop (primary) |
| `mobile-sm` | 320 | 568 | Small phone (optional) |
| `desktop-xl` | 1920 | 1080 | Large monitor (optional) |

### 4.2 Screenshot types per breakpoint

For each section × breakpoint:
1. **Above-fold**: viewport-height crop, quality 90 JPEG — shows first impression
2. **Full-page**: `fullPage: true`, quality 85 JPEG — shows entire content
3. **Mid-page sections**: scroll to 50%/75% and capture — shows content below fold

Always use `deviceScaleFactor: 2` for Retina/HiDPI quality.

### 4.3 Screenshot naming convention

```
{OUT}/{section-slug}/{breakpoint}-above-fold.jpg
{OUT}/{section-slug}/{breakpoint}-full-page.jpg
{OUT}/{section-slug}/{breakpoint}-mid{N}.jpg
```

---

## Phase 5 — Automated Layout Analysis

Run this evaluation on every page × breakpoint immediately after navigation.
See `scripts/capture.js` — the `analyzeLayout()` function is embedded there.

```javascript
const analysis = await page.evaluate(() => {
  // 1. Horizontal overflow detection
  const overflow = [];
  document.querySelectorAll('*').forEach(el => {
    if (el.scrollWidth > document.documentElement.clientWidth + 5) {
      overflow.push({
        tag: el.tagName,
        cls: el.className?.toString().slice(0, 80),
        scrollW: el.scrollWidth
      });
    }
  });

  // 2. Touch target size (WCAG 2.5.5 — minimum 44×44px)
  const smallTargets = [];
  document.querySelectorAll('a,button,[role="button"],[role="link"]').forEach(el => {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && (r.width < 44 || r.height < 44)) {
      smallTargets.push({
        tag: el.tagName,
        text: (el.innerText || el.getAttribute('aria-label') || '').trim().slice(0, 40),
        w: Math.round(r.width),
        h: Math.round(r.height)
      });
    }
  });

  // 3. Broken images
  const broken = [];
  document.querySelectorAll('img').forEach(img => {
    if (!img.complete || img.naturalWidth === 0) {
      broken.push(img.alt || img.src.slice(-50));
    }
  });

  // 4. Text overflow / truncation
  const truncated = [];
  document.querySelectorAll('p,h1,h2,h3,h4,span,td,li').forEach(el => {
    if (el.scrollWidth > el.clientWidth + 2 && el.clientWidth > 0) {
      truncated.push({ tag: el.tagName, text: el.innerText?.slice(0, 40) });
    }
  });

  return {
    pageW: document.documentElement.scrollWidth,
    viewW: document.documentElement.clientWidth,
    pageH: document.body.scrollHeight,
    hScroll: document.documentElement.scrollWidth > document.documentElement.clientWidth + 5,
    overflow: overflow.slice(0, 8),
    smallTargets,
    broken,
    truncated: truncated.slice(0, 10)
  };
});
```

---

## Phase 6 — Figma Design Comparison (when Figma MCP is available)

If the user provides a Figma URL and the Figma MCP (`mcp__figma-console__*`) is connected:

### 6.1 Get connected file status
```
mcp__figma-console__figma_get_status
```

### 6.2 Map QA sections to Figma page IDs
```
mcp__figma-console__figma_get_file_data (verbosity: summary, depth: 1)
```
Match page names (e.g. "✅ My Account", "✅ Headers") to the sections you captured.

### 6.3 For each relevant Figma page, check:

**Component sizes** — run against Button, Nav Button, Header pages:
```javascript
// In figma_execute:
const componentSet = page.children.find(n => n.type === 'COMPONENT_SET');
componentSet.children.map(c => ({ name: c.name, size: { w: c.width, h: c.height } }))
```

**Mobile frame existence** — critical check:
```javascript
// Does a 360px or 375px frame exist for this page?
const mobileFrame = page.children.find(n =>
  'width' in n && n.width <= 390 && n.type !== 'TEXT'
);
```
If no mobile frame exists → **Design Gap** finding (high severity).

**Design vs implementation delta** — compare Figma component dimensions to
what the automated analysis measured in the QA environment.

### 6.4 Run built-in accessibility audit
```
mcp__figma-console__figma_audit_component_accessibility (nodeId of component page)
mcp__figma-console__figma_lint_design (nodeId of page frame)
```

---

## Phase 7 — Live Browser Inspection (when Chrome MCP is available)

If the user has the site open in Chrome and `mcp__Claude_in_Chrome__*` is connected:

```
mcp__Claude_in_Chrome__tabs_context_mcp   → get tab ID
mcp__Claude_in_Chrome__read_page (filter: "interactive") → get all interactive elements
mcp__Claude_in_Chrome__javascript_tool    → run custom analysis
mcp__Claude_in_Chrome__resize_window      → test specific breakpoints
```

Use this for real-time inspection of the live page the user is viewing.

---

## Phase 8 — Issue Classification

Classify every finding before writing the report. Use this taxonomy:

### Severity levels

| Severity | Criteria | Examples from common issues |
|---|---|---|
| **CRITICAL** | Feature completely unusable on breakpoint; data inaccessible; layout broken beyond recovery | Sidebar forces 2× viewport width, horizontal scroll hides content |
| **HIGH** | Core workflow impaired; WCAG AA failure affecting all users | Broken product images, nav icon buttons 36px (< 44px WCAG) |
| **MEDIUM** | UX degraded but still usable; WCAG AA failure affecting some users | CTA buttons 36px height, long page scroll on mobile, UUIDs as list names |
| **LOW** | Polish issue; minor inconvenience; WCAG AA borderline | Filter button not visible, breadcrumb link 20px tall |

### Map each issue to rules broken

See `references/wcag-rules.md` for the full reference. Common mappings:

| Issue type | WCAG criterion | Other rule |
|---|---|---|
| Touch target < 44px | 2.5.5 Target Size (AA) | Apple HIG 44pt; Material 48dp |
| Horizontal scroll on mobile | 1.4.10 Reflow (AA) | — |
| Content clipped / unusable on mobile | 1.3.4 Orientation (AA) | — |
| Text too small to read in cramped layout | 1.4.4 Resize Text (AA) | — |
| Broken/missing images with no alt fallback | 1.1.1 Non-text Content (A) | — |
| Missing mobile design / no responsive layout | 1.4.10 Reflow (AA) | — |
| No visible focus state | 2.4.7 Focus Visible (AA) | — |
| Low contrast text | 1.4.3 Contrast Minimum (AA) | — |
| No label on hamburger button | 4.1.2 Name, Role, Value (A) | — |

---

## Phase 9 — DOCX Report Generation

Generate a professional DOCX using the `docx` npm package. See `scripts/generate-report.js`
for the full template — adapt the issue list from your analysis results.

### Report structure (always use this order)

```
1. Cover page
   - Site name, environment, date, tester, breakpoints tested

2. Executive Summary
   - Section status overview table (✅/⚠️/❌ per section per breakpoint)
   - Issue count by severity (Critical / High / Medium / Low)

3. Section-by-Section Findings
   For each section:
   - URL
   - 3-column breakpoint comparison screenshot (mobile | tablet | desktop)
   - Numbered issue blocks (one per issue)
     - Severity badge (colour-coded)
     - Affected pages
     - Description (what is broken and why it matters)
     - Rules broken (WCAG criterion + platform guidelines)
     - Recommendations (specific, actionable code-level fixes)
     - Screenshots illustrating the issue

4. Global Issues (issues affecting all/most sections)

5. Appendix: Screenshot Gallery
   - All sections at all breakpoints for reference

6. Recommendations Summary (prioritised list)
```

### DOCX technical specs

```javascript
// Document dimensions — US Letter
page: { size: { width: 12240, height: 15840 } }  // DXA units
margins: { top: 1080, right: 1080, bottom: 1080, left: 1080 }
contentWidth: 9360  // DXA = 6.5 inches usable

// Severity colours
CRITICAL: { bg: 'FFEBEE', text: 'C62828' }
HIGH:     { bg: 'FFF3E0', text: 'BF360C' }
MEDIUM:   { bg: 'FFFDE7', text: '795548' }
LOW:      { bg: 'E3F2FD', text: '1565C0' }

// Image handling — always parse JPEG dimensions from file header
function getJpegDims(filePath) {
  const buf = fs.readFileSync(filePath);
  let i = 2;
  while (i < buf.length) {
    const marker = buf.readUInt16BE(i); i += 2;
    if (marker >= 0xFFC0 && marker <= 0xFFCF && marker !== 0xFFC4 && marker !== 0xFFC8) {
      return { h: buf.readUInt16BE(i + 3), w: buf.readUInt16BE(i + 5) };
    }
    i += buf.readUInt16BE(i);
  }
  return { w: 800, h: 600 };
}

// Scale image to fit content width, preserve aspect ratio
function fitToWidth(imgPath, targetWidthDxa) {
  const { w, h } = getJpegDims(imgPath);
  const targetH = Math.round((h / w) * targetWidthDxa);
  return { width: Math.round(targetWidthDxa * 0.0139), height: Math.round(targetH * 0.0139) };
}

// deviceScaleFactor: 2 → divide pixel dimensions by 2 before passing to ImageRun
```

### Output

Save the DOCX to the user-specified directory (or same dir as screenshots):
```
{OUT}/../SiteName_Design_QA_{YYYY-MM-DD}.docx
```

---

## Phase 10 — Storybook & Design System QA (when available)

If the user has a Storybook or local design system codebase:

### 10.1 Check component implementation vs design tokens

```bash
# Find button size definitions
grep -rn "h-9\|size-9\|h-8\|h-10\|size-\[" src/ libs/ --include="*.tsx" --include="*.ts"
```

Look for hardcoded pixel values instead of design tokens. Flag any interactive element
with height below 44px (h-9 = 36px, h-10 = 40px — both fail WCAG 2.5.5).

### 10.2 Check for missing responsive modifiers

```bash
# Find flex layouts without responsive collapse
grep -rn "flex flex-row\|flex-row" src/ libs/ apps/ --include="*.tsx" | grep -v "md:flex-col\|sm:flex-col"
```

Sidebar layouts missing responsive variants are a common source of CRITICAL issues.

### 10.3 Check for mobile design gaps

For each page component, verify a mobile layout variant exists in Figma:
- Match component name to Figma page list
- Check if any frame ≤ 390px width exists on that page
- If not → report Design Gap

---

## Output summary

At the end, report to the user:

```
✅ Design QA Complete
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Sections audited:     <N>
Breakpoints tested:   375px / 768px / 1440px
Screenshots captured: <N>
Issues found:         <X> Critical  <X> High  <X> Medium  <X> Low

Report: <path>
Screenshots: <dir>
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
```

---

## Multi-project workflow

This skill is designed to work across multiple client projects without editing any scripts.
All site-specific values live in a single JSON config file per project.

### File layout

```
design-qa-skill/
  config/
    template.json        ← copy this for every new project
    sysco.json           ← Sysco CX Storefront (pre-filled example)
    client-name.json     ← your next client (create from template)
  scripts/
    capture.js           ← never edit — reads from --config
    generate-report.js   ← never edit — reads from --config
```

### New project setup (< 5 minutes)

```bash
# 1. Copy the template
cp config/template.json config/my-client.json

# 2. Edit only these fields in config/my-client.json:
#    project.name, auth.type, auth.email, auth.password,
#    site.homeUrl, sections.list (or set autoDiscover: true),
#    output.screenshotDir, output.reportPath

# 3. Run capture
node scripts/capture.js --config config/my-client.json

# 4. Add findings to config/my-client.json → "issues" array

# 5. Generate report
node scripts/generate-report.js --config config/my-client.json
```

### Config file sections

| Section | What to fill in | Required |
|---|---|---|
| `project` | name, environment, Figma URL, repo path | name required |
| `auth` | type (none/standard/saml), email, password | type required |
| `site` | homeUrl, loginPagePatterns | homeUrl required |
| `breakpoints` | array of {label, width, height} | defaults work for most projects |
| `sections` | autoDiscover: true, or explicit list | one or the other |
| `output` | screenshotDir, reportPath | both required |
| `capture` | timeouts, delays, deviceScaleFactor | defaults work for most projects |
| `issues` | array of findings (fill after analysis) | required for report |

### Auth type reference

| `auth.type` | When to use |
|---|---|
| `"none"` | Public site, no login required |
| `"standard"` | Email + password on the same page |
| `"saml"` | Enterprise SSO: email on page A → redirect → password on IdP page B |

### loginPagePatterns

Add any URL substrings that indicate the user was redirected to login.
The script uses these to detect session expiry and re-authenticate inline.
```json
"loginPagePatterns": ["/login", "/auth", "/saml", "okta.com", "sso.", "idp.", "secure-q"]
```

### Scripts reference

| Script | Usage | When |
|---|---|---|
| `scripts/capture.js --config config/x.json` | Auth + screenshots + layout analysis | Always first |
| `scripts/generate-report.js --config config/x.json` | DOCX report | After capture |

---

## Common failure modes and fixes

| Symptom | Cause | Fix |
|---|---|---|
| `waitForSelector 'input' failed` | Page not loaded yet | Add `delay(3000)` before selector |
| Auth redirects back to login | SAML redirect didn't complete | Increase `delay` after nav1 to 5000ms |
| `ExecutionContext was destroyed` | Button click caused navigation | Use `page.keyboard.press('Enter')` instead |
| `ENOENT` on screenshot save | Output directory not created | Add `fs.mkdirSync(dir, { recursive: true })` |
| `Navigation timeout` | Slow QA environment | Increase timeout to 60000ms, use `.catch()` |
| Session lost between pages | New page/browser context | Use single `page` object throughout |
| Screenshot is blank | Page still loading | Add `page.waitForLoadState('networkidle')` |
| Images too large in DOCX | Missing scale calculation | Always use `fitToWidth()` helper |
