import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { getSessionNote, listNotedSessions, saveSessionNote } from '../core/notes.mjs';
import { classifyCacheDrop } from '../core/cache-attribution.mjs';
import { buildComparisonMetrics } from '../core/compare.mjs';
import { assembleAllDemoFiles } from '../scripts/build-demo.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const CLI_PATH = path.join(REPO_ROOT, 'cli.mjs');

test('core/notes persists Antigravity session stars, tags, and notes atomically and filters cleanly', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-notes-'));
  const notesPath = path.join(tmpDir, '.agy-context-notes.json');
  try {
    saveSessionNote('sess-alpha', { starred: true, tags: 'perf, 排障, PERF', note: 'Fixed cache drop' }, { notesPath });
    saveSessionNote('sess-beta', { starred: false, tags: ['refactor'], note: 'Split core modules' }, { notesPath });

    const a = getSessionNote('sess-alpha', { notesPath });
    assert.equal(a.starred, true);
    assert.deepEqual(a.tags, ['perf', '排障']);
    assert.equal(a.note, 'Fixed cache drop');

    assert.equal(listNotedSessions({ starredOnly: true }, { notesPath }).length, 1);
    assert.equal(listNotedSessions({ tag: 'refactor' }, { notesPath }).length, 1);

    saveSessionNote('sess-beta', { starred: false, tags: [], note: '' }, { notesPath });
    assert.equal(listNotedSessions({}, { notesPath }).length, 1);

    const out1 = execFileSync(process.execPath, [CLI_PATH, 'note', 'sess-cli', '--star', '--tag', 'v3,bench', '--text', 'CLI test note', '--json'], {
      encoding: 'utf8',
      env: { ...process.env, AGY_CONTEXT_NOTES: notesPath },
    });
    assert.equal(JSON.parse(out1).entry.starred, true);

    const out2 = execFileSync(process.execPath, [CLI_PATH, 'notes', '--starred', '--json'], {
      encoding: 'utf8',
      env: { ...process.env, AGY_CONTEXT_NOTES: notesPath },
    });
    assert.equal(JSON.parse(out2).total, 2);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('core/cache-attribution and core/compare classify causes and compute winners accurately', () => {
  const drop = classifyCacheDrop({
    turnIdx: 4, turnNum: 2, stepIndex: 18, ts: 1700000000,
    prevHitRate: 0.95, hitRate: 0.35, ctxTokens: 100000, deltaTokens: 22000,
    gapSec: 12, modelName: 'claude-sonnet', prevModelName: 'gemini-pro',
    modelSwitched: true, isCompact: false, compactionSaved: 0, lastToolName: 'read_file',
  });
  assert.equal(drop.cause_code, 'model_switch');
  assert.equal(drop.drop_pct, 60);
  assert.equal(drop.lost_cache_tokens, 60000);

  const metrics = buildComparisonMetrics(
    { total_duration_s: 100, avg_cache_hit_rate: 0.95, estimated_cost_usd: 1.5, estimated_cache_savings_usd: 5.0 },
    { total_duration_s: 150, avg_cache_hit_rate: 0.80, estimated_cost_usd: 2.5, estimated_cache_savings_usd: 3.0 },
  );
  const costRow = metrics.find((m) => m.key === 'estimated_cost_usd');
  const hitRow = metrics.find((m) => m.key === 'avg_cache_hit_rate');
  assert.equal(costRow.better, 'a');
  assert.equal(hitRow.better, 'a');
});

test('project stays strictly Antigravity-focused with semantic insights/js split and zero chart tooltips', () => {
  assert.equal(fs.existsSync(path.join(REPO_ROOT, 'core', 'adapters')), false);
  assert.equal(fs.existsSync(path.join(REPO_ROOT, 'insights', 'js', 'dashboard.js')), false);
  for (const mod of ['charts.js', 'overview.js', 'session-detail.js', 'mcp-client.js']) {
    assert.equal(fs.existsSync(path.join(REPO_ROOT, 'insights', 'js', mod)), true);
  }
  const overviewSrc = fs.readFileSync(path.join(REPO_ROOT, 'insights', 'js', 'overview.js'), 'utf8');
  assert.doesNotMatch(overviewSrc, /class="d7-col[^"]*"[^>]*title=/);
  assert.doesNotMatch(overviewSrc, /class="hm-sq[^"]*"[^>]*title=/);
  assert.doesNotMatch(overviewSrc, /agy-tip/);
});

test('all 4 dual-surface GitHub Pages demo files are freshly built and Antigravity-only', () => {
  const files = assembleAllDemoFiles();
  assert.equal(files.length, 4);
  for (const f of files) {
    assert.equal(fs.existsSync(f.outPath), true, `${f.rel} should exist`);
    const actual = fs.readFileSync(f.outPath, 'utf8').replace(/\r\n/g, '\n');
    assert.equal(actual, f.content, `${f.rel} should match freshly assembled output`);
  }
  const sidecarDemo = fs.readFileSync(path.join(REPO_ROOT, 'docs', 'demo', 'index.html'), 'utf8');
  assert.doesNotMatch(sidecarDemo, /src="\/preload\.js"/);
  const landing = fs.readFileSync(path.join(REPO_ROOT, 'docs', 'index.html'), 'utf8');
  assert.doesNotMatch(landing, /Codex|Claude|Gemini/i);
});
