/**
 * Build single-file `ui.html` from modular `ui/` sources (zero dependencies).
 *
 * Usage:
 *   node scripts/build-ui.mjs           # build ui.html
 *   node scripts/build-ui.mjs --check   # verify ui.html matches ui/ sources (CI check)
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const UI_DIR = path.join(REPO_ROOT, 'ui');
const OUT_HTML = path.join(REPO_ROOT, 'ui.html');

export const JS_MODULES = [
  'js/i18n.js',
  'js/core.js',
  'js/live.js',
  'js/context-charts.js',
  'js/turns.js',
  'js/context.js',
  'js/fleet.js',
  'js/activity.js',
  'js/export.js',
  'js/alerts.js',
  'js/palette.js',
  'js/shortcuts.js',
  'js/runtime.js',
];

function readPart(rel) {
  const full = path.join(UI_DIR, rel);
  if (!fs.existsSync(full)) {
    throw new Error(`Missing UI source part: ui/${rel}`);
  }
  return fs.readFileSync(full, 'utf8').replace(/\r\n/g, '\n').replace(/\n+$/, '');
}

export function assembleUiHtml() {
  const styles = readPart('styles.css');
  const themeBoot = readPart('theme-boot.js');
  const body = readPart('body.html');
  const scripts = JS_MODULES.map((m) => readPart(m)).join('\n\n');

  return [
    '<!DOCTYPE html>',
    '<html lang="zh-CN">',
    '<head>',
    '  <meta charset="UTF-8" />',
    '  <meta name="viewport" content="width=device-width, initial-scale=1.0" />',
    '  <title>AGY Context</title>',
    '  <script src="/preload.js"></script>',
    '  <style>',
    styles,
    '  </style>',
    '  <script>',
    themeBoot,
    '  </script>',
    '</head>',
    '<body>',
    body,
    '',
    '  <script>',
    scripts,
    '  </script>',
    '</body>',
    '</html>',
    '',
  ].join('\n');
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const checkOnly = process.argv.includes('--check');
  const assembled = assembleUiHtml();

  // Validate syntax of all inline <script> blocks
  const scriptBlocks = [...assembled.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  for (let i = 0; i < scriptBlocks.length; i++) {
    if (!scriptBlocks[i].trim()) continue;
    new Function(scriptBlocks[i]);
  }

  if (checkOnly) {
    const existing = fs.existsSync(OUT_HTML) ? fs.readFileSync(OUT_HTML, 'utf8').replace(/\r\n/g, '\n') : '';
    if (existing !== assembled) {
      console.error('ERROR: ui.html is out of sync with ui/ sources. Run: node scripts/build-ui.mjs');
      process.exit(1);
    }
    console.log(`ui.html is up-to-date (${assembled.length} chars, ${scriptBlocks.length} script blocks validated).`);
  } else {
    fs.writeFileSync(OUT_HTML, assembled, 'utf8');
    console.log(`Built ui.html successfully (${assembled.length} chars, ${JS_MODULES.length} JS modules validated).`);
  }
}
