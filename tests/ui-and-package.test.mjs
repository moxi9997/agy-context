import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { assembleUiHtml } from '../scripts/build-ui.mjs';
import { assembleInsightsHtml } from '../scripts/build-insights.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');

test('ui.html is freshly built and matches modular ui/ sources', () => {
  const built = assembleUiHtml();
  const onDisk = fs.readFileSync(path.join(REPO_ROOT, 'ui.html'), 'utf8').replace(/\r\n/g, '\n');
  assert.equal(onDisk, built, 'Run `node scripts/build-ui.mjs` to sync ui.html with ui/ sources');
});

test('mcp/insights_app.html is freshly built and matches modular insights/ sources', () => {
  const built = assembleInsightsHtml();
  const onDisk = fs.readFileSync(path.join(REPO_ROOT, 'mcp/insights_app.html'), 'utf8').replace(/\r\n/g, '\n');
  assert.equal(onDisk, built, 'Run `node scripts/build-insights.mjs` to sync mcp/insights_app.html with insights/ sources');
});

test('All inline <script> blocks in ui.html and mcp/insights_app.html are syntactically valid', () => {
  for (const rel of ['ui.html', 'mcp/insights_app.html']) {
    const html = fs.readFileSync(path.join(REPO_ROOT, rel), 'utf8');
    const scripts = [...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
    assert.ok(scripts.length >= 2, `${rel} should have inline scripts`);
    scripts.forEach((code, idx) => {
      if (!code.trim()) return;
      assert.doesNotThrow(() => new Function(code), `${rel} script[${idx}] failed syntax check`);
    });
  }
});

test('ui.html has zero colliding host theme variables and supports both Light and Dark themes', () => {
  const ui = fs.readFileSync(path.join(REPO_ROOT, 'ui.html'), 'utf8');
  const colliding = ui.match(/var\(--(bg|text|border)\)/g) || [];
  assert.deepEqual(colliding, [], 'Found host-colliding CSS vars in ui.html');
  assert.ok(ui.includes(':root[data-agy-theme="light"]'), 'Missing light theme palette in ui.html');
  assert.ok(ui.includes('window.__agySetThemePref'), 'Missing manual theme preference API');
  assert.ok(ui.includes('renderTurnGanttHtml'), 'Missing Turn Gantt waterfall renderer');
  assert.ok(ui.includes('evaluateProactiveAlerts'), 'Missing proactive alert engine');
  assert.ok(ui.includes('toggleUiLang'), 'Missing bilingual i18n toggle in ui.html');
  assert.ok(ui.includes('prefsMenu'), 'Missing header preferences popover in ui.html');
  assert.ok(ui.includes('estimated_cache_savings_usd'), 'Missing cache savings display in ui.html');
  assert.ok(ui.includes('initCommandPalette'), 'Missing Cmd/Ctrl+K Command Palette in ui.html');
  assert.ok(ui.includes('buildStandaloneHtmlReport'), 'Missing standalone HTML report exporter in ui.html');
  assert.ok(ui.includes('ctxHealthCard'), 'Missing Session Health Doctor card in ui.html');
  assert.ok(ui.includes('syncTabInk'), 'Missing sliding tab ink bar in ui.html');
  assert.ok(ui.includes('split-resizer'), 'Missing wide-mode draggable split resizer in ui.html');
  assert.ok(ui.includes('tlHud'), 'Missing interactive timeline hover HUD in ui.html');
  assert.ok(ui.includes('copyWithFeedback'), 'Missing inline copy confirmation in ui.html');
  assert.ok(ui.includes('backPill'), 'Missing jump-back breadcrumb pill in ui.html');

  const app = fs.readFileSync(path.join(REPO_ROOT, 'mcp/insights_app.html'), 'utf8');
  assert.ok(app.includes(':root[data-theme="light"]'), 'Missing light theme palette in insights_app.html');
  assert.ok(app.includes('renderCompareView'), 'Missing Session A/B Compare view in insights_app.html');
  assert.ok(app.includes('buildPeriodReportMarkdown'), 'Missing Period Review Report generator in insights_app.html');
  assert.ok(app.includes('renderSavingsAndBudgetStrip'), 'Missing Cache Savings & Budget Guard strip in insights_app.html');
  assert.ok(app.includes('renderAppTurnGantt'), 'Missing collapsed-by-default Turn Gantt in insights_app.html');
  assert.ok(app.includes('renderAppPaletteModal'), 'Missing Cmd/Ctrl+K Command Palette in insights_app.html');
  assert.ok(app.includes('bindAppPaletteEvents'), 'Missing zero-rerender palette binder in insights_app.html');
  assert.ok(app.includes('btnAppCmdk'), 'Missing header Cmd+K trigger pill in insights_app.html');
  assert.ok(app.includes('renderSourceAndNotesBar'), 'Missing multi-agent source & notes filter bar in insights_app.html');
  assert.ok(app.includes('renderSessionNoteModal'), 'Missing session star/tag/note modal in insights_app.html');
  assert.ok(app.includes('toggleAppLang'), 'Missing bilingual i18n toggle in insights_app.html');
});

test('Export privacy redaction masks usernames, emails, and API tokens', () => {
  const exportSrc = fs.readFileSync(path.join(REPO_ROOT, 'ui/js/export.js'), 'utf8');
  const fn = new Function(`${exportSrc}\nreturn redactSensitiveText;`)();
  const sample = 'Read /Users/alice/app, C:/Users/Carol/doc and C:\\Users\\Bob\\key.txt with api_key=supersecretvalue99 Bearer eyJhbGciOiJIUzI1NiJ9.abc sk-proj1234567890abcdef alice@example.com';
  const redacted = fn(sample);
  assert.ok(!redacted.includes('alice'), 'username/email leaked');
  assert.ok(!redacted.includes('Bob'), 'Windows username leaked');
  assert.ok(!redacted.includes('Carol'), 'Windows forward-slash username leaked');
  assert.ok(!redacted.includes('supersecretvalue99'), 'api_key value leaked');
  assert.ok(!redacted.includes('sk-proj1234567890abcdef'), 'API key leaked');
  assert.ok(!redacted.includes('eyJhbGciOiJIUzI1NiJ9'), 'Bearer token leaked');
  assert.ok(redacted.includes('/Users/<user>'));
  assert.ok(redacted.includes('C:\\Users\\<user>'));
  assert.ok(redacted.includes('C:/Users/<user>'));
  assert.ok(redacted.includes('<redacted-email>'));
});

test('Plugin manifests and config schemas are valid JSON with required keys', () => {
  const plugin = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'plugin.json'), 'utf8'));
  assert.equal(plugin.name, 'agy-context');
  assert.match(plugin.version, /^\d+\.\d+\.\d+$/);

  const sidecar = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'sidecars/panel/sidecar.json'), 'utf8'));
  assert.equal(sidecar.command, 'node');
  assert.equal(sidecar.has_web_ui, true);

  const mcp = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'mcp_config.json'), 'utf8'));
  assert.equal(mcp.mcpServers['agy-context'].command, 'node');
});
