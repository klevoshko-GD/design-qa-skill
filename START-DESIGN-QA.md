# Design QA — How to Start

## For a new client project (first time)

### Step 1 — Create a config file

```bash
cd /Users/kseniialevoshko/Documents/Sysco/design-qa-skill
cp config/template.json config/my-client.json
```

Open `config/my-client.json` and fill in:

```json
{
  "project": { "name": "Client Name", "environment": "QA" },
  "auth":    { "type": "saml", "email": "user@email.com", "password": "pass" },
  "site":    { "homeUrl": "https://client.qa.example.com" },
  "sections": { "autoDiscover": true },
  "output":  {
    "screenshotDir": "~/Documents/design-qa/client-name",
    "reportPath":    "~/Documents/design-qa/client-name/Design_QA_Report.docx"
  }
}
```

Auth types: `"none"` · `"standard"` (same-page email+password) · `"saml"` (two-step SSO)

### Step 2 — Paste this prompt into Claude Code

```
Run a full responsive Design QA using the design-qa skill.

Config file: config/my-client.json

Skill location: /Users/kseniialevoshko/Documents/Sysco/design-qa-skill/SKILL.md
```

Claude will run all phases automatically:
1. Load config and install dependencies
2. Authenticate and capture screenshots at 375 / 768 / 1440px
3. Analyse layout issues (overflow, touch targets, broken images)
4. Cross-reference Figma design system (if figmaUrl is in config)
5. Map issues to source code (if repoPath is in config)
6. Generate the DOCX report

---

## For an existing project (re-run / incremental)

```
Run Design QA using config/my-client.json — skip capture, use existing screenshots.
Update the issues list in the config and regenerate the report.
```

or for a full re-run after fixes:

```
Re-run Design QA for config/my-client.json — full capture and report.
Compare results against the previous qa-results.json to identify regressions.
```

---

## Run scripts manually (without Claude)

```bash
cd /Users/kseniialevoshko/Documents/Sysco/design-qa-skill

# Install dependencies (once)
npm install puppeteer docx

# Capture screenshots + layout analysis
node scripts/capture.js --config config/my-client.json

# Generate DOCX report (after filling issues in config)
node scripts/generate-report.js --config config/my-client.json
```

---

## Available configs

| Config file | Project | Auth |
|---|---|---|
| `config/template.json` | Template — copy for new projects | — |
| `config/sysco.json` | Sysco CX Storefront (QA) | SAML |

---

## Sysco CX Storefront (ready to use)

```
Run a full responsive Design QA using the design-qa skill.

Config file: config/sysco.json

Skill location: /Users/kseniialevoshko/Documents/Sysco/design-qa-skill/SKILL.md
```

---

## Config quick reference

```jsonc
{
  "project": {
    "name": "...",                  // appears in report header/footer
    "environment": "QA",           // QA | Staging | Production
    "figmaUrl": "https://...",     // optional — enables Figma comparison
    "figmaDesignSystemNodeId": "", // optional — node to audit in Figma
    "repoPath": "/path/to/repo"    // optional — enables code location mapping
  },
  "auth": {
    "type": "saml",                // none | standard | saml
    "email": "...",
    "password": "..."
  },
  "site": {
    "homeUrl": "https://...",
    "loginPagePatterns": ["/login", "/auth", "/saml", "idp.", "sso."]
    // Add any SSO-specific URL patterns for this client
  },
  "breakpoints": [                 // defaults work for most projects
    { "label": "mobile",  "width": 375,  "height": 812  },
    { "label": "tablet",  "width": 768,  "height": 1024 },
    { "label": "desktop", "width": 1440, "height": 900  }
  ],
  "sections": {
    "autoDiscover": true,          // true = extract from site nav automatically
    "list": []                     // explicit list (used when autoDiscover: false)
  },
  "output": {
    "screenshotDir": "~/...",      // ~ is expanded automatically
    "reportPath": "~/....docx"
  },
  "capture": {
    "deviceScaleFactor": 2,        // 2 = Retina quality
    "navigationTimeout": 45000,
    "authTimeout": 35000,
    "delayAfterNav": 2000,
    "delayAfterSamlRedirect": 4000 // increase to 6000 for slow SSO
  },
  "issues": [                      // fill this after capture + analysis
    {
      "id": 1,
      "severity": "CRITICAL",      // CRITICAL | HIGH | MEDIUM | LOW
      "title": "...",
      "affected": "Section @ breakpoints",
      "description": "...",
      "rules": ["WCAG X.X.X — ..."],
      "recommendations": ["fix description"],
      "screenshots": ["slug/mobile-above-fold.jpg"]
    }
  ]
}
```

---

## Skill files

```
design-qa-skill/
  SKILL.md                    ← attach to Claude Code (main skill definition)
  START-DESIGN-QA.md          ← this file
  config/
    template.json             ← copy for each new client
    sysco.json                ← Sysco example (pre-filled)
    your-client.json          ← create from template
  scripts/
    capture.js                ← screenshots + layout analysis (no editing needed)
    generate-report.js        ← DOCX generator (no editing needed)
  references/
    wcag-rules.md             ← WCAG criterion reference
    issue-taxonomy.md         ← severity / category / priority guide
```
