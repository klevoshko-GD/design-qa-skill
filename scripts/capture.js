/**
 * Design QA — Authenticated Screenshot Capture + Layout Analysis
 *
 * Usage:
 *   node scripts/capture.js --config config/your-client.json
 *
 * Output (paths defined in your config):
 *   {screenshotDir}/{section-slug}/mobile-above-fold.jpg  (+ tablet, desktop)
 *   {screenshotDir}/{section-slug}/mobile-full-page.jpg   (+ tablet, desktop)
 *   {screenshotDir}/qa-results.json                       (metrics for report generation)
 *
 * To create a new project config:
 *   cp config/template.json config/my-client.json
 *   # Edit config/my-client.json, then run the command above
 */

const puppeteer = require('puppeteer');
const fs        = require('fs');
const path      = require('path');
const os        = require('os');

// ─── Load config from --config flag ──────────────────────────────────────────
function loadConfig() {
  const flagIdx = process.argv.indexOf('--config');
  if (flagIdx === -1 || !process.argv[flagIdx + 1]) {
    console.error('\nUsage: node scripts/capture.js --config config/your-client.json\n');
    console.error('Available configs:');
    const cfgDir = path.join(__dirname, '..', 'config');
    if (fs.existsSync(cfgDir)) {
      fs.readdirSync(cfgDir)
        .filter(f => f.endsWith('.json') && f !== 'template.json')
        .forEach(f => console.error(`  --config config/${f}`));
    }
    console.error('\nTo create a new config: cp config/template.json config/your-client.json\n');
    process.exit(1);
  }

  const cfgPath = path.resolve(process.argv[flagIdx + 1]);
  if (!fs.existsSync(cfgPath)) {
    console.error(`\nConfig file not found: ${cfgPath}\n`);
    process.exit(1);
  }

  const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));

  // Expand ~ in paths
  const expandHome = p => p?.replace(/^~/, os.homedir()) || p;
  cfg.output.screenshotDir = expandHome(cfg.output.screenshotDir);
  cfg.output.reportPath    = expandHome(cfg.output.reportPath);

  console.log(`\n📋 Config loaded: ${path.basename(cfgPath)}`);
  console.log(`   Project: ${cfg.project.name} (${cfg.project.environment})`);
  console.log(`   Auth:    ${cfg.auth.type}`);
  console.log(`   Output:  ${cfg.output.screenshotDir}\n`);

  return cfg;
}

const CONFIG = loadConfig();

const delay = ms => new Promise(r => setTimeout(r, ms));

function isLoginPage(url) {
  const patterns = CONFIG.site.loginPagePatterns || ['/login', '/auth', '/saml', 'idp.', 'sso.'];
  return patterns.some(p => url.includes(p));
}

function expandUrl(url) {
  // If section URL is relative, make it absolute using homeUrl base
  if (url.startsWith('/')) {
    const base = new URL(CONFIG.site.homeUrl);
    return `${base.protocol}//${base.host}${url}`;
  }
  return url;
}

// ─── AUTH: SAML / TWO-STEP ────────────────────────────────────────────────────
async function doAuthSaml(page) {
  const authDelay = CONFIG.capture?.delayAfterSamlRedirect ?? 4000;
  console.log('  [auth] Starting SAML auth...');
  await delay(authDelay);
  console.log('  [auth] URL:', page.url().slice(0, 80));

  // Step 1: Email input — try selectors in priority order
  let emailEl = null;
  for (let attempt = 0; attempt < 6; attempt++) {
    emailEl =
      await page.$('input[data-testid="input"]') ||
      await page.$('input[name="email-username"]') ||
      await page.$('input[autocomplete="username"]') ||
      await page.$('input[type="email"]') ||
      await page.$('input[placeholder*="Email" i]') ||
      await page.$('input[placeholder*="email" i]') ||
      await page.$('input[placeholder*="username" i]') ||
      await page.$('input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]):not([type="submit"])');
    if (emailEl) break;
    console.log(`  [auth] No email input found (attempt ${attempt + 1}/6), waiting...`);
    await delay(2000);
  }
  if (!emailEl) throw new Error('[auth] Email input not found after 6 attempts');

  await emailEl.click({ clickCount: 3 });
  await emailEl.type(CONFIG.auth.email, { delay: 50 });
  console.log('  [auth] Email typed');

  // CRITICAL: set waitForNavigation BEFORE the key press
  const nav1 = page.waitForNavigation({ waitUntil: 'networkidle2', timeout: CONFIG.capture?.authTimeout ?? 25000 });
  await page.keyboard.press('Enter');
  await nav1.catch(e => console.log('  [auth] nav1:', e.message.slice(0, 60)));
  await delay(authDelay);
  console.log('  [auth] After email submit:', page.url().slice(0, 80));

  // Step 2: Password — may be on a different domain (SAML IdP)
  let pwEl = null;
  for (let attempt = 0; attempt < 6; attempt++) {
    pwEl =
      await page.$('input[type="password"]') ||
      await page.$('input[name="password"]') ||
      await page.$('input[autocomplete="current-password"]');
    if (pwEl) break;
    console.log(`  [auth] No password input found (attempt ${attempt + 1}/6), waiting...`);
    await delay(2000);
  }
  if (!pwEl) throw new Error('[auth] Password input not found after 6 attempts');

  await pwEl.click({ clickCount: 3 });
  await pwEl.type(CONFIG.auth.password, { delay: 50 });
  console.log('  [auth] Password typed');

  const nav2 = page.waitForNavigation({ waitUntil: 'networkidle2', timeout: CONFIG.capture?.authTimeout ?? 35000 });
  await page.keyboard.press('Enter');
  await nav2.catch(e => console.log('  [auth] nav2:', e.message.slice(0, 60)));
  await delay(authDelay);
  console.log('  [auth] Logged in:', page.url().slice(0, 80));
}

// ─── AUTH: STANDARD (email + password on same page) ──────────────────────────
async function doAuthStandard(page) {
  console.log('  [auth] Starting standard auth...');
  await page.waitForSelector('input', { timeout: 15000 });

  const emailEl =
    await page.$('input[type="email"]') ||
    await page.$('input[name="email"]') ||
    await page.$('input[autocomplete="username"]') ||
    await page.$('input[placeholder*="email" i]');

  const pwEl = await page.$('input[type="password"]');

  if (!emailEl) throw new Error('[auth] Email input not found on standard login page');
  if (!pwEl)    throw new Error('[auth] Password input not found on standard login page');

  await emailEl.click({ clickCount: 3 });
  await emailEl.type(CONFIG.auth.email, { delay: 50 });
  await pwEl.click({ clickCount: 3 });
  await pwEl.type(CONFIG.auth.password, { delay: 50 });

  const nav = page.waitForNavigation({ waitUntil: 'networkidle2', timeout: CONFIG.capture?.authTimeout ?? 30000 });
  await page.keyboard.press('Enter');
  await nav.catch(e => console.log('  [auth] nav:', e.message.slice(0, 60)));
  await delay(CONFIG.capture?.delayAfterNav ?? 2000);
  console.log('  [auth] Logged in:', page.url().slice(0, 80));
}

async function doAuth(page) {
  if (CONFIG.auth.type === 'saml')     return doAuthSaml(page);
  if (CONFIG.auth.type === 'standard') return doAuthStandard(page);
  // 'none' — no auth needed
}

// ─── LAYOUT ANALYSIS ─────────────────────────────────────────────────────────
async function analyzeLayout(page) {
  return page.evaluate(() => {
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

    const smallTargets = [];
    document.querySelectorAll('a,button,[role="button"],[role="link"]').forEach(el => {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && (r.width < 44 || r.height < 44)) {
        smallTargets.push({
          tag:  el.tagName,
          text: (el.innerText || el.getAttribute('aria-label') || '').trim().slice(0, 40),
          w:    Math.round(r.width),
          h:    Math.round(r.height)
        });
      }
    });

    const broken = [];
    document.querySelectorAll('img').forEach(img => {
      if (!img.complete || img.naturalWidth === 0) {
        broken.push(img.alt || img.getAttribute('src')?.slice(-50) || 'unknown');
      }
    });

    const truncated = [];
    document.querySelectorAll('p,h1,h2,h3,h4,span,td,li').forEach(el => {
      if (el.scrollWidth > el.clientWidth + 2 && el.clientWidth > 0) {
        truncated.push({ tag: el.tagName, text: el.innerText?.slice(0, 40) });
      }
    });

    return {
      pageW:        document.documentElement.scrollWidth,
      viewW:        document.documentElement.clientWidth,
      pageH:        document.body.scrollHeight,
      hScroll:      document.documentElement.scrollWidth > document.documentElement.clientWidth + 5,
      overflow:     overflow.slice(0, 8),
      smallTargets,
      broken,
      truncated:    truncated.slice(0, 10),
    };
  });
}

// ─── CAPTURE ONE SECTION AT ONE BREAKPOINT ───────────────────────────────────
async function captureSection(page, section, bp) {
  const dir = path.join(CONFIG.output.screenshotDir, section.slug);
  fs.mkdirSync(dir, { recursive: true });

  const scaleFactor = CONFIG.capture?.deviceScaleFactor ?? 2;
  const navTimeout  = CONFIG.capture?.navigationTimeout ?? 45000;
  const navDelay    = CONFIG.capture?.delayAfterNav ?? 2000;

  await page.setViewport({ width: bp.width, height: bp.height, deviceScaleFactor: scaleFactor });
  await page.goto(expandUrl(section.url), { waitUntil: 'networkidle2', timeout: navTimeout })
    .catch(e => console.log(`  [nav] ${e.message.slice(0, 60)}`));
  await delay(navDelay);

  // Re-auth inline if session expired
  if (isLoginPage(page.url())) {
    console.log(`  [auth] Session expired, re-authenticating...`);
    await doAuth(page);
    await page.goto(expandUrl(section.url), { waitUntil: 'networkidle2', timeout: navTimeout })
      .catch(() => {});
    await delay(navDelay);
  }

  console.log(`  [${bp.label}] ${section.label}: ${page.url().slice(0, 70)}`);

  const prefix = path.join(dir, `${bp.label}`);

  // Above-fold
  await page.setViewport({ width: bp.width, height: bp.height, deviceScaleFactor: scaleFactor });
  await page.screenshot({ path: `${prefix}-above-fold.jpg`, type: 'jpeg', quality: 90 });

  // Full-page
  await page.screenshot({ path: `${prefix}-full-page.jpg`, type: 'jpeg', quality: 85, fullPage: true });

  // Mid-page (if content is tall enough)
  const pageH = await page.evaluate(() => document.body.scrollHeight);
  if (pageH > bp.height * 1.5) {
    await page.evaluate(y => window.scrollTo(0, y), Math.round(pageH * 0.4));
    await delay(400);
    await page.screenshot({ path: `${prefix}-mid1.jpg`, type: 'jpeg', quality: 85 });

    await page.evaluate(y => window.scrollTo(0, y), Math.round(pageH * 0.7));
    await delay(400);
    await page.screenshot({ path: `${prefix}-mid2.jpg`, type: 'jpeg', quality: 85 });
  }
  await page.evaluate(() => window.scrollTo(0, 0));

  // Layout analysis
  const metrics = await analyzeLayout(page);

  const issues = [];
  if (metrics.hScroll)            issues.push('HORIZONTAL SCROLL');
  if (metrics.overflow.length)     issues.push(`${metrics.overflow.length} overflow elements`);
  if (metrics.smallTargets.length) issues.push(`${metrics.smallTargets.length} small touch targets`);
  if (metrics.broken.length)       issues.push(`${metrics.broken.length} broken images`);
  if (metrics.truncated.length)    issues.push(`${metrics.truncated.length} truncated text`);

  const issueStr = issues.join(' | ') || 'none';
  console.log(`         ${metrics.pageW}×${metrics.pageH} | hScroll: ${metrics.hScroll} | ${issueStr}`);

  return { bp: bp.label, size: `${metrics.pageW}×${metrics.pageH}`, hScroll: metrics.hScroll, issues, details: metrics };
}

// ─── AUTO-DISCOVER NAV SECTIONS ───────────────────────────────────────────────
async function discoverSections(page) {
  const links = await page.evaluate(() => {
    return Array.from(document.querySelectorAll('a[href]'))
      .map(a => ({ href: a.href, text: a.innerText.trim().slice(0, 60) }))
      .filter(l => l.href.startsWith(window.location.origin))
      .filter(l => !l.href.includes('#') && !l.href.includes('logout'))
      .filter(l => l.href !== window.location.href);
  });

  const seen = new Set();
  const sections = [];
  for (const link of links) {
    const key = new URL(link.href).pathname;
    if (!seen.has(key)) {
      seen.add(key);
      sections.push({
        slug:  key.replace(/\//g, '-').replace(/^-/, '') || 'home',
        label: link.text || key,
        url:   link.href,
      });
    }
  }
  return sections;
}

// ─── MAIN ─────────────────────────────────────────────────────────────────────
(async () => {
  fs.mkdirSync(CONFIG.output.screenshotDir, { recursive: true });

  const browser = await puppeteer.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
  });
  const page = await browser.newPage();

  // ── Authenticate once ─────────────────────────────────────────────────────
  console.log('[1/3] Authenticating...');
  await page.goto(CONFIG.site.homeUrl, { waitUntil: 'networkidle2', timeout: 30000 });
  await delay(2000);
  if (CONFIG.auth.type !== 'none' && isLoginPage(page.url())) {
    await doAuth(page);
  }
  console.log('      Logged in:', page.url().slice(0, 80));

  // ── Resolve sections ──────────────────────────────────────────────────────
  let sections;
  if (CONFIG.sections.autoDiscover) {
    console.log('\n[1.5/3] Auto-discovering sections...');
    sections = await discoverSections(page);
    console.log(`        Found ${sections.length} sections:`, sections.map(s => s.label).join(', '));
  } else {
    sections = CONFIG.sections.list;
    console.log(`\n[1.5/3] Using ${sections.length} configured sections:`, sections.map(s => s.label).join(', '));
  }

  // ── Capture ───────────────────────────────────────────────────────────────
  console.log(`\n[2/3] Capturing ${sections.length} sections × ${CONFIG.breakpoints.length} breakpoints...`);
  const results = [];

  for (const section of sections) {
    console.log(`\n  → ${section.label} (${section.url})`);
    const bpResults = [];
    for (const bp of CONFIG.breakpoints) {
      const result = await captureSection(page, section, bp);
      bpResults.push(result);
    }
    results.push({ slug: section.slug, label: section.label, url: section.url, breakpoints: bpResults });
  }

  // ── Save qa-results.json ──────────────────────────────────────────────────
  const resultsPath = path.join(CONFIG.output.screenshotDir, 'qa-results.json');
  fs.writeFileSync(resultsPath, JSON.stringify({
    capturedAt: new Date().toISOString(),
    project:    CONFIG.project.name,
    site:       CONFIG.site.homeUrl,
    sections:   results,
  }, null, 2));

  // ── Summary ───────────────────────────────────────────────────────────────
  console.log(`\n[3/3] Done.`);
  console.log(`      Screenshots: ${CONFIG.output.screenshotDir}`);
  console.log(`      Results JSON: ${resultsPath}`);

  let critCount = 0;
  console.log('\n━━━ Issue Summary ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  for (const s of results) {
    for (const bp of s.breakpoints) {
      if (bp.issues.length > 0) {
        if (bp.hScroll) critCount++;
        console.log(`  ${s.label} @ ${bp.bp}: ${bp.issues.join(' | ')}`);
      }
    }
  }
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  if (critCount > 0) console.log(`\n⚠️  ${critCount} section/breakpoint(s) with horizontal scroll (CRITICAL)`);
  console.log(`\n▶  Next: node scripts/generate-report.js --config ${process.argv[process.argv.indexOf('--config') + 1]}\n`);

  await browser.close();
})().catch(err => {
  console.error('\n[ERROR]', err.message);
  console.error(err.stack);
  process.exit(1);
});
