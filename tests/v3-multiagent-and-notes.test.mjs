import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { parseJsonlSessionFile } from '../core/adapters/jsonl-agent.mjs';
import { getSessionNote, listNotedSessions, saveSessionNote } from '../core/notes.mjs';
import { classifyCacheDrop } from '../core/cache-attribution.mjs';
import { buildComparisonMetrics } from '../core/compare.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const CLI_PATH = path.join(REPO_ROOT, 'cli.mjs');

test('parseJsonlSessionFile accurately parses Codex CLI JSONL transcripts', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-codex-'));
  const fp = path.join(tmpDir, 'codex-sample.jsonl');
  try {
    const lines = [
      JSON.stringify({ timestamp: '2026-12-11T10:00:00Z', type: 'session_meta', payload: { session_id: 'cdx-001', cwd: '/Users/dev/work/my-app', context_window: 200000 } }),
      JSON.stringify({ timestamp: '2026-12-11T10:00:01Z', type: 'turn_context', payload: { model: 'gpt-5-codex', cwd: '/Users/dev/work/my-app' } }),
      JSON.stringify({ timestamp: '2026-12-11T10:00:02Z', type: 'response_item', payload: { type: 'message', role: 'user', content: [{ text: 'Refactor auth middleware' }] } }),
      JSON.stringify({ timestamp: '2026-12-11T10:00:05Z', type: 'response_item', payload: { type: 'custom_tool_call', name: 'shell_exec' } }),
      JSON.stringify({
        timestamp: '2026-12-11T10:00:08Z',
        type: 'event_msg',
        payload: {
          type: 'token_count',
          info: {
            model_context_window: 200000,
            total_token_usage: { input_tokens: 100000, cached_input_tokens: 90000, output_tokens: 4000, total_tokens: 104000 },
            last_token_usage: { input_tokens: 10000, cached_input_tokens: 90000 },
          },
        },
      }),
      JSON.stringify({ timestamp: '2026-12-11T10:00:10Z', type: 'event_msg', payload: { type: 'task_complete', duration_ms: 8500 } }),
    ];
    fs.writeFileSync(fp, lines.join('\n') + '\n', 'utf8');

    const parsed = parseJsonlSessionFile(fp, 'codex');
    assert.ok(parsed);
    assert.equal(parsed.conversation_id, 'codex:cdx-001');
    assert.equal(parsed.source, 'codex');
    assert.equal(parsed.workspace, 'my-app');
    assert.equal(parsed.model, 'gpt-5-codex');
    assert.equal(parsed.title, 'Refactor auth middleware');
    assert.equal(parsed.input_tokens, 10000);
    assert.equal(parsed.cache_read_tokens, 90000);
    assert.equal(parsed.output_tokens, 4000);
    assert.equal(parsed.cache_hit_rate, 0.9);
    assert.equal(parsed.tool_calls, 1);
    assert.ok(parsed.estimated_cost_usd > 0);
    assert.ok(parsed.estimated_cache_savings_usd > 0);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('parseJsonlSessionFile accurately parses Claude Code JSONL transcripts', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-claude-'));
  const fp = path.join(tmpDir, 'claude-sample.jsonl');
  try {
    const lines = [
      JSON.stringify({ timestamp: '2026-12-11T11:00:00Z', type: 'user', sessionId: 'clc-999', cwd: '/home/dev/payments-api', message: { role: 'user', content: 'Fix Stripe webhook signature' } }),
      JSON.stringify({
        timestamp: '2026-12-11T11:00:06Z',
        type: 'assistant',
        sessionId: 'clc-999',
        message: {
          role: 'assistant',
          model: 'claude-sonnet-4-5',
          content: [{ type: 'tool_use', name: 'Read' }, { type: 'text', text: 'Checking webhook handler' }],
          usage: { input_tokens: 8000, cache_creation_input_tokens: 2000, cache_read_input_tokens: 90000, output_tokens: 1500 },
        },
      }),
    ];
    fs.writeFileSync(fp, lines.join('\n') + '\n', 'utf8');

    const parsed = parseJsonlSessionFile(fp, 'claude-code');
    assert.ok(parsed);
    assert.equal(parsed.conversation_id, 'claude-code:clc-999');
    assert.equal(parsed.source, 'claude-code');
    assert.equal(parsed.workspace, 'payments-api');
    assert.equal(parsed.model, 'claude-sonnet-4-5');
    assert.equal(parsed.input_tokens, 10000);
    assert.equal(parsed.cache_read_tokens, 90000);
    assert.equal(parsed.output_tokens, 1500);
    assert.equal(parsed.cache_hit_rate, 0.9);
    assert.equal(parsed.tool_calls, 1);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('core/notes persists stars, tags, and notes atomically and filters cleanly', () => {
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

    // Clearing all fields removes entry cleanly
    saveSessionNote('sess-beta', { starred: false, tags: [], note: '' }, { notesPath });
    assert.equal(listNotedSessions({}, { notesPath }).length, 1);

    // Verify CLI note & notes commands against isolated AGY_CONTEXT_NOTES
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
