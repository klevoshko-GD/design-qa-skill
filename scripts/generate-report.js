/**
 * Design QA — DOCX Report Generator
 *
 * Run AFTER capture.js has finished.
 * Reads qa-results.json + screenshot files from the config, produces a professional DOCX.
 *
 * Usage:
 *   node scripts/generate-report.js --config config/your-client.json
 *
 * Requires:
 *   npm install docx
 */

const {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, ImageRun,
  Header, Footer, AlignmentType, HeadingLevel, BorderStyle, WidthType, ShadingType,
  VerticalAlign, PageNumber, PageBreak, LevelFormat,
} = require('docx');
const fs   = require('fs');
const path = require('path');
const os   = require('os');

// ─── Load config from --config flag ──────────────────────────────────────────
function loadConfig() {
  const flagIdx = process.argv.indexOf('--config');
  if (flagIdx === -1 || !process.argv[flagIdx + 1]) {
    console.error('\nUsage: node scripts/generate-report.js --config config/your-client.json\n');
    process.exit(1);
  }
  const cfgPath = path.resolve(process.argv[flagIdx + 1]);
  if (!fs.existsSync(cfgPath)) {
    console.error(`\nConfig file not found: ${cfgPath}\n`);
    process.exit(1);
  }
  const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
  const expandHome = p => p?.replace(/^~/, os.homedir()) || p;
  cfg.output.screenshotDir = expandHome(cfg.output.screenshotDir);
  cfg.output.reportPath    = expandHome(cfg.output.reportPath);

  console.log(`\n📋 Config loaded: ${path.basename(cfgPath)}`);
  console.log(`   Project: ${cfg.project.name} (${cfg.project.environment})`);
  console.log(`   Screenshots: ${cfg.output.screenshotDir}`);
  console.log(`   Report: ${cfg.output.reportPath}\n`);
  return cfg;
}

const CONFIG = loadConfig();

// ─── JPEG dimension parser ────────────────────────────────────────────────────
function getJpegDims(filePath) {
  try {
    const buf = fs.readFileSync(filePath);
    let i = 2;
    while (i < buf.length) {
      const marker = buf.readUInt16BE(i); i += 2;
      if (marker >= 0xFFC0 && marker <= 0xFFCF && marker !== 0xFFC4 && marker !== 0xFFC8) {
        return { h: buf.readUInt16BE(i + 3), w: buf.readUInt16BE(i + 5) };
      }
      i += buf.readUInt16BE(i);
    }
  } catch {}
  return { w: 800, h: 600 };
}

// ─── Helpers ──────────────────────────────────────────────────────────────────
const CW = 9360; // content width in DXA (US Letter, 1" margins each side)

const SEV = {
  CRITICAL: { bg: 'FFEBEE', fg: 'C62828' },
  HIGH:     { bg: 'FFF3E0', fg: 'BF360C' },
  MEDIUM:   { bg: 'FFFDE7', fg: '795548' },
  LOW:      { bg: 'E3F2FD', fg: '1565C0' },
};

const border1   = { style: BorderStyle.SINGLE, size: 1, color: 'CCCCCC' };
const borders1  = { top: border1, bottom: border1, left: border1, right: border1 };
const noBorder  = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
const noBorders = { top: noBorder, bottom: noBorder, left: noBorder, right: noBorder };
const SP = (b, a) => ({ spacing: { before: b || 0, after: a || 0 } });

function spacer(pts = 120) {
  return new Paragraph({ ...SP(0, pts), children: [new TextRun('')] });
}
function rule() {
  return new Paragraph({
    ...SP(80, 80),
    border: { bottom: { style: BorderStyle.SINGLE, size: 4, color: 'CFD8DC', space: 1 } },
    children: [],
  });
}
function h1(text) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_1, ...SP(360, 120),
    children: [new TextRun({ text, font: 'Arial', size: 36, bold: true, color: '1A237E' })],
  });
}
function h2(text) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_2, ...SP(240, 80),
    children: [new TextRun({ text, font: 'Arial', size: 28, bold: true, color: '283593' })],
  });
}
function body(text) {
  return new Paragraph({
    ...SP(60, 60),
    children: [new TextRun({ text, font: 'Arial', size: 22 })],
  });
}
function bullet(text) {
  return new Paragraph({
    numbering: { reference: 'bullets', level: 0 }, ...SP(40, 40),
    children: [new TextRun({ text, font: 'Arial', size: 22 })],
  });
}
function pageBreak() {
  return new Paragraph({ children: [new PageBreak()] });
}

function imgRun(relativePath, targetWidthDxa) {
  const fullPath = path.join(CONFIG.output.screenshotDir, relativePath);
  if (!fs.existsSync(fullPath)) {
    console.log(`  [img] Not found, skipping: ${relativePath}`);
    return null;
  }
  const data = fs.readFileSync(fullPath);
  const { w, h } = getJpegDims(fullPath);
  // deviceScaleFactor:2 means file pixels are 2× logical — divide by 2 for correct sizing
  const tw = targetWidthDxa;
  const th = Math.round((h / w) * tw);
  return new ImageRun({
    type: 'jpg', data,
    transformation: { width: Math.round(tw * 0.0139), height: Math.round(th * 0.0139) },
    altText: { title: path.basename(fullPath), description: relativePath, name: relativePath },
  });
}

function imgPara(relativePath, targetWidthDxa) {
  const run = imgRun(relativePath, targetWidthDxa);
  return run ? new Paragraph({ alignment: AlignmentType.LEFT, children: [run] }) : null;
}

// ─── Issue block ──────────────────────────────────────────────────────────────
function buildIssueBlock(issue) {
  const s = SEV[issue.severity] || SEV.MEDIUM;
  const items = [];

  // Severity badge + title
  items.push(spacer(80));
  items.push(new Table({
    width: { size: CW, type: WidthType.DXA },
    columnWidths: [1300, CW - 1300],
    rows: [new TableRow({ children: [
      new TableCell({
        width: { size: 1300, type: WidthType.DXA }, borders: noBorders,
        shading: { fill: s.bg, type: ShadingType.CLEAR },
        margins: { top: 80, bottom: 80, left: 160, right: 160 },
        verticalAlign: VerticalAlign.CENTER,
        children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [
          new TextRun({ text: issue.severity, font: 'Arial', size: 18, bold: true, color: s.fg })
        ]})],
      }),
      new TableCell({
        width: { size: CW - 1300, type: WidthType.DXA }, borders: noBorders,
        shading: { fill: s.bg, type: ShadingType.CLEAR },
        margins: { top: 80, bottom: 80, left: 160, right: 160 },
        children: [new Paragraph({ children: [
          new TextRun({ text: `Issue ${issue.id}: ${issue.title}`, font: 'Arial', size: 24, bold: true, color: '212121' })
        ]})],
      }),
    ]})],
  }));

  // Affected pages
  items.push(new Table({
    width: { size: CW, type: WidthType.DXA },
    columnWidths: [1800, CW - 1800],
    rows: [new TableRow({ children: [
      new TableCell({
        width: { size: 1800, type: WidthType.DXA }, borders: borders1,
        shading: { fill: 'F5F5F5', type: ShadingType.CLEAR },
        margins: { top: 60, bottom: 60, left: 120, right: 120 },
        children: [new Paragraph({ children: [new TextRun({ text: 'Affected Pages', font: 'Arial', size: 20, bold: true })] })],
      }),
      new TableCell({
        width: { size: CW - 1800, type: WidthType.DXA }, borders: borders1,
        margins: { top: 60, bottom: 60, left: 120, right: 120 },
        children: [new Paragraph({ children: [new TextRun({ text: issue.affected, font: 'Arial', size: 20 })] })],
      }),
    ]})],
  }));

  // Description
  items.push(spacer(60));
  items.push(new Paragraph({ ...SP(60, 40), children: [new TextRun({ text: 'Description', font: 'Arial', size: 22, bold: true })] }));
  items.push(body(issue.description));

  // Rules
  if (issue.rules?.length) {
    items.push(new Paragraph({ ...SP(80, 40), children: [new TextRun({ text: 'Rules Broken', font: 'Arial', size: 22, bold: true })] }));
    issue.rules.forEach(r => items.push(bullet(r)));
  }

  // Recommendations
  if (issue.recommendations?.length) {
    items.push(new Paragraph({ ...SP(80, 40), children: [new TextRun({ text: 'Recommendations', font: 'Arial', size: 22, bold: true })] }));
    issue.recommendations.forEach(r => items.push(bullet(r)));
  }

  // Screenshots
  const validShots = (issue.screenshots || []).filter(s =>
    fs.existsSync(path.join(CONFIG.output.screenshotDir, s))
  );

  if (validShots.length > 0) {
    items.push(spacer(60));
    items.push(new Paragraph({ ...SP(60, 40), children: [new TextRun({ text: 'Screenshots', font: 'Arial', size: 22, bold: true })] }));

    if (validShots.length === 1) {
      const p = imgPara(validShots[0], CW);
      if (p) items.push(p);
    } else if (validShots.length === 2) {
      const hw   = Math.floor(CW / 2) - 80;
      const runs = validShots.map(s => imgRun(s, hw)).filter(Boolean);
      if (runs.length) items.push(new Paragraph({ children: runs.flatMap((r, i) => i < runs.length - 1 ? [r, new TextRun('  ')] : [r]) }));
    } else {
      const tw   = Math.floor(CW / 3) - 60;
      const runs = validShots.slice(0, 3).map(s => imgRun(s, tw)).filter(Boolean);
      if (runs.length) items.push(new Paragraph({ children: runs.flatMap((r, i) => i < runs.length - 1 ? [r, new TextRun('  ')] : [r]) }));
      if (validShots.length > 3) {
        const runs2 = validShots.slice(3).map(s => imgRun(s, tw)).filter(Boolean);
        if (runs2.length) { items.push(spacer(40)); items.push(new Paragraph({ children: runs2.flatMap((r, i) => i < runs2.length - 1 ? [r, new TextRun('  ')] : [r]) })); }
      }
    }

    items.push(new Paragraph({ ...SP(20, 40), children: [
      new TextRun({ text: validShots.map(s => path.basename(s)).join('  |  '), font: 'Arial', size: 18, italics: true, color: '757575' })
    ]}));
  }

  items.push(rule());
  return items;
}

// ─── Summary table ────────────────────────────────────────────────────────────
function buildSummaryTable(qaResults) {
  const colW = [2600, 1100, 1100, 1100, CW - 5900];
  const headers = ['Page / Section', 'Mobile', 'Tablet', 'Desktop', 'Key Issues'];

  const headerCells = headers.map((h, i) => new TableCell({
    width: { size: colW[i], type: WidthType.DXA }, borders: borders1,
    shading: { fill: '1A237E', type: ShadingType.CLEAR },
    margins: { top: 80, bottom: 80, left: 120, right: 120 },
    children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [
      new TextRun({ text: h, font: 'Arial', size: 20, bold: true, color: 'FFFFFF' })
    ]})],
  }));

  const statusIcon = (bpData) => {
    if (!bpData) return '—';
    if (bpData.hScroll || bpData.issues?.some(i => i.includes('HORIZONTAL'))) return '❌';
    if (bpData.issues?.length > 0) return '⚠️';
    return '✅';
  };
  const statusBg = (icon) => icon === '❌' ? 'FFEBEE' : icon === '⚠️' ? 'FFF3E0' : 'F1F8E9';

  // Build a label → breakpoint labels map from config
  const bpLabels = CONFIG.breakpoints.map(b => b.label);

  const rows = (qaResults?.sections || []).map(section => {
    const bpMap = {};
    (section.breakpoints || []).forEach(bp => { bpMap[bp.bp] = bp; });
    const allIssues = (section.breakpoints || []).flatMap(b => b.issues || []);
    const keyIssues = [...new Set(allIssues)].slice(0, 3).join('; ') || 'None found';

    const statusCells = bpLabels.slice(0, 3).map((label, i) => {
      const bp   = bpMap[label];
      const icon = statusIcon(bp);
      return new TableCell({ width: { size: colW[i + 1], type: WidthType.DXA }, borders: borders1,
        shading: { fill: statusBg(icon), type: ShadingType.CLEAR },
        margins: { top: 60, bottom: 60, left: 80, right: 80 },
        children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [
          new TextRun({ text: icon, font: 'Arial', size: 22 })
        ]})],
      });
    });

    return new TableRow({ children: [
      new TableCell({ width: { size: colW[0], type: WidthType.DXA }, borders: borders1,
        margins: { top: 60, bottom: 60, left: 120, right: 120 },
        children: [new Paragraph({ children: [new TextRun({ text: section.label, font: 'Arial', size: 20, bold: true })] })],
      }),
      ...statusCells,
      new TableCell({ width: { size: colW[4], type: WidthType.DXA }, borders: borders1,
        margins: { top: 60, bottom: 60, left: 120, right: 120 },
        children: [new Paragraph({ children: [new TextRun({ text: keyIssues, font: 'Arial', size: 18 })] })],
      }),
    ]});
  });

  return new Table({
    width: { size: CW, type: WidthType.DXA },
    columnWidths: colW,
    rows: [new TableRow({ children: headerCells }), ...rows],
  });
}

// ─── MAIN ─────────────────────────────────────────────────────────────────────
async function main() {
  // Load qa-results.json if present
  const resultsPath = path.join(CONFIG.output.screenshotDir, 'qa-results.json');
  let qaResults = null;
  if (fs.existsSync(resultsPath)) {
    qaResults = JSON.parse(fs.readFileSync(resultsPath, 'utf8'));
    console.log(`Loaded qa-results.json: ${qaResults.sections?.length} sections`);
  } else {
    console.log('No qa-results.json found — generating report from config issues only');
  }

  // Validate issues
  const issues = CONFIG.issues?.filter(i => !i._template) || [];
  if (issues.length === 0) {
    console.warn('⚠️  No issues found in config. Add issues to the "issues" array in your config file.');
  }

  const reportDate = new Date().toISOString().split('T')[0];
  const bpStr = CONFIG.breakpoints.map(b => `${b.width}px`).join(' · ');

  const children = [];

  // ── Cover page ────────────────────────────────────────────────────────────
  children.push(spacer(600));
  children.push(new Paragraph({ alignment: AlignmentType.CENTER, children: [
    new TextRun({ text: CONFIG.project.name, font: 'Arial', size: 56, bold: true, color: '1A237E' })
  ]}));
  children.push(new Paragraph({ alignment: AlignmentType.CENTER, ...SP(40, 0), children: [
    new TextRun({ text: 'Responsive Design QA Report', font: 'Arial', size: 36, bold: true, color: '283593' })
  ]}));
  children.push(spacer(200));
  children.push(new Paragraph({
    alignment: AlignmentType.CENTER,
    border: { top: { style: BorderStyle.SINGLE, size: 6, color: '1A237E', space: 1 }, bottom: { style: BorderStyle.SINGLE, size: 6, color: '1A237E', space: 1 } },
    ...SP(80, 80),
    children: [new TextRun({ text: `Date: ${reportDate}  |  Environment: ${CONFIG.project.environment}  |  Breakpoints: ${bpStr}`, font: 'Arial', size: 22, color: '37474F' })],
  }));
  children.push(pageBreak());

  // ── Executive Summary ─────────────────────────────────────────────────────
  children.push(h1('Executive Summary'));
  if (qaResults) {
    children.push(h2('Section Status'));
    children.push(buildSummaryTable(qaResults));
    children.push(spacer(120));
  }

  // Issue counts
  const counts = issues.reduce((acc, i) => { acc[i.severity] = (acc[i.severity] || 0) + 1; return acc; }, {});
  children.push(h2('Issues by Severity'));
  children.push(new Table({
    width: { size: CW, type: WidthType.DXA },
    columnWidths: [Math.floor(CW / 4), Math.floor(CW / 4), Math.floor(CW / 4), CW - Math.floor(CW / 4) * 3],
    rows: [new TableRow({ children: ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'].map(sev => {
      const s     = SEV[sev];
      const count = counts[sev] || 0;
      return new TableCell({
        width: { size: Math.floor(CW / 4), type: WidthType.DXA }, borders: borders1,
        shading: { fill: s.bg, type: ShadingType.CLEAR },
        margins: { top: 120, bottom: 120, left: 80, right: 80 },
        children: [
          new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: String(count), font: 'Arial', size: 56, bold: true, color: s.fg })] }),
          new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: sev, font: 'Arial', size: 20, bold: true, color: s.fg })] }),
        ],
      });
    })})],
  }));
  children.push(pageBreak());

  // ── Findings ──────────────────────────────────────────────────────────────
  children.push(h1('Findings'));
  const sevOrder = { CRITICAL: 0, HIGH: 1, MEDIUM: 2, LOW: 3 };
  const sorted   = [...issues].sort((a, b) => (sevOrder[a.severity] || 3) - (sevOrder[b.severity] || 3));
  sorted.forEach(issue => children.push(...buildIssueBlock(issue)));

  // ── End of report ─────────────────────────────────────────────────────────
  children.push(pageBreak());
  children.push(spacer(400));
  children.push(new Paragraph({ alignment: AlignmentType.CENTER, children: [
    new TextRun({ text: 'End of Report', font: 'Arial', size: 28, bold: true, color: '9E9E9E' })
  ]}));
  children.push(new Paragraph({ alignment: AlignmentType.CENTER, ...SP(80, 0), children: [
    new TextRun({ text: `${CONFIG.project.name} · Design QA · ${reportDate}`, font: 'Arial', size: 20, color: 'BDBDBD' })
  ]}));

  // ── Build document ────────────────────────────────────────────────────────
  const doc = new Document({
    numbering: {
      config: [{ reference: 'bullets', levels: [{
        level: 0, format: LevelFormat.BULLET, text: '\u2022', alignment: AlignmentType.LEFT,
        style: { paragraph: { indent: { left: 540, hanging: 260 } } }
      }]}],
    },
    sections: [{
      properties: { page: { size: { width: 12240, height: 15840 }, margin: { top: 1080, right: 1080, bottom: 1080, left: 1080 } } },
      headers: { default: new Header({ children: [new Paragraph({
        border: { bottom: { style: BorderStyle.SINGLE, size: 4, color: '1A237E', space: 1 } }, ...SP(0, 80),
        children: [
          new TextRun({ text: `${CONFIG.project.name} — Design QA Report`, font: 'Arial', size: 18, color: '546E7A' }),
          new TextRun({ text: '\t', font: 'Arial', size: 18 }),
          new TextRun({ text: reportDate, font: 'Arial', size: 18, color: '9E9E9E' }),
        ],
        tabStops: [{ type: 'right', position: 8280 }],
      })]}) },
      footers: { default: new Footer({ children: [new Paragraph({
        border: { top: { style: BorderStyle.SINGLE, size: 4, color: 'CFD8DC', space: 1 } }, ...SP(80, 0),
        children: [
          new TextRun({ text: `${CONFIG.project.environment} Environment`, font: 'Arial', size: 18, color: '9E9E9E' }),
          new TextRun({ text: '\tPage ', font: 'Arial', size: 18, color: '546E7A' }),
          new TextRun({ children: [PageNumber.CURRENT], font: 'Arial', size: 18, color: '546E7A' }),
        ],
        tabStops: [{ type: 'right', position: 8280 }],
      })]}) },
      children,
    }],
  });

  // Ensure output dir exists
  fs.mkdirSync(path.dirname(CONFIG.output.reportPath), { recursive: true });

  console.log('Packing DOCX...');
  const buffer = await Packer.toBuffer(doc);
  fs.writeFileSync(CONFIG.output.reportPath, buffer);
  console.log(`\n✅ Report saved: ${CONFIG.output.reportPath}`);
  console.log(`   Size: ${(buffer.length / 1024 / 1024).toFixed(1)} MB`);
  console.log(`   Issues: ${issues.length} total (${['CRITICAL','HIGH','MEDIUM','LOW'].map(s => `${counts[s]||0} ${s}`).join(' · ')})\n`);
}

main().catch(err => { console.error(err.message, err.stack); process.exit(1); });
