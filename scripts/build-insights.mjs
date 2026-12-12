/**
 * Zero-dependency assembler for AGY Context Global Insights MCP App (`mcp/insights_app.html`).
 * Combines modular `insights/` source files + verbatim MCP Apps vendor SDK into single-file `mcp/insights_app.html`.
 *
 * Usage:
 *   node scripts/build-insights.mjs          # builds mcp/insights_app.html and validates scripts
 *   node scripts/build-insights.mjs --check  # verifies mcp/insights_app.html matches insights/ sources
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const INSIGHTS_DIR = path.join(REPO_ROOT, 'insights');
const OUT_HTML = path.join(REPO_ROOT, 'mcp', 'insights_app.html');

const JS_MODULES = [
  'js/i18n.js',
  'js/helpers.js',
  'js/diff-render.js',
  'js/budget.js',
  'js/notes-ui.js',
  'js/advisor-ui.js',
  'js/gantt.js',
  'js/report.js',
  'js/compare.js',
  'js/palette.js',
  'js/charts.js',
  'js/overview.js',
  'js/session-detail.js',
  'js/mcp-client.js',
];

function readNorm(rel) {
  return fs.readFileSync(path.join(INSIGHTS_DIR, rel), 'utf8').replace(/\r\n/g, '\n');
}

export function assembleInsightsHtml() {
  const styles = readNorm('styles.css').trimEnd();
  const themeBoot = readNorm('theme-boot.js').trimEnd();
  const vendor = readNorm('vendor/mcp-ext-apps.js');
  const appCode = JS_MODULES.map((m) => readNorm(m).trim()).join('\n\n');

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>AGY Context</title>
<style>
${styles}
</style>
<script>
${themeBoot}
</script>
</head>
<body>
<div id="root"><div class="loading">正在连接 AGY Context 数据源…</div></div>
<script type="module">${vendor}
${appCode}
</script>
</body>
</html>
`;
}

export function validateInsightsScripts(html) {
  const scripts = [...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  if (scripts.length < 2) {
    throw new Error(`Expected >= 2 inline <script> blocks in insights_app.html, found ${scripts.length}`);
  }
  scripts.forEach((code, idx) => {
    if (!code.trim()) return;
    new Function(code);
  });
  return scripts.length;
}

const isCli = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isCli) {
  const checkOnly = process.argv.includes('--check');
  const built = assembleInsightsHtml();
  const scriptCount = validateInsightsScripts(built);

  if (checkOnly) {
    const existing = fs.existsSync(OUT_HTML)
      ? fs.readFileSync(OUT_HTML, 'utf8').replace(/\r\n/g, '\n')
      : '';
    if (existing !== built) {
      console.error('mcp/insights_app.html is out of sync with insights/ sources. Run: node scripts/build-insights.mjs');
      process.exit(1);
    }
    console.log(`mcp/insights_app.html is up-to-date (${built.length} chars, ${scriptCount} script blocks validated).`);
  } else {
    fs.writeFileSync(OUT_HTML, built, 'utf8');
    console.log(`Built mcp/insights_app.html successfully (${built.length} chars, ${JS_MODULES.length} JS modules validated).`);
  }
}
