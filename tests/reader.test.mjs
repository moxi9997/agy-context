import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';

import { __testables, openRo, searchCrossSessions } from '../reader.mjs';

const {
  decodeVarint,
  parseProto,
  shortPath,
  baseNameCross,
  extractProgramName,
  extractSkillName,
  extractWorkspaceLabel,
  getModelPricing,
  estimateCostUsd,
  analyzeTranscript,
} = __testables;

test('Protobuf wire decoder decodes varints & length-delimited strings', () => {
  // field 1 (varint = 150 -> 0x08 0x96 0x01), field 2 (bytes "hi" -> 0x12 0x02 0x68 0x69)
  const buf = Buffer.from([0x08, 0x96, 0x01, 0x12, 0x02, 0x68, 0x69]);
  const fields = parseProto(buf);
  assert.equal(fields.length, 2);
  assert.deepEqual(fields[0], [1, 'varint', 150]);
  assert.equal(fields[1][0], 2);
  assert.equal(fields[1][1], 'bytes');
  assert.equal(Buffer.from(fields[1][2]).toString('utf8'), 'hi');

  // Truncated varint returns null cleanly
  assert.equal(decodeVarint(Buffer.from([0x80, 0x80]), 0), null);
});

test('Cross-platform path & workspace normalization (Windows + POSIX)', () => {
  assert.equal(baseNameCross('C:\\Users\\Alice\\repo\\ui.html'), 'ui.html');
  assert.equal(baseNameCross('/Users/alice/repo/ui.html/'), 'ui.html');
  assert.equal(shortPath('file:///C:/Users/Someone/work/project/src/index.ts'), '…/project/src/index.ts');
  assert.equal(shortPath('file:///c%3A/dev/app/a/b/c.mjs'), '…/a/b/c.mjs');
  assert.equal(extractWorkspaceLabel('["file:///C:/Projects/agy-context"]'), 'agy-context');
  assert.equal(extractWorkspaceLabel('/Users/dev/plugins'), 'plugins');
});

test('extractProgramName handles bash, PowerShell, and Windows CMD wrappers', () => {
  assert.equal(extractProgramName('NODE_ENV=test cd /tmp && node scripts/build-ui.mjs'), 'node');
  assert.equal(extractProgramName('& "C:\\Program Files\\nodejs\\node.exe" server.mjs'), 'node');
  assert.equal(extractProgramName('$env:CI="1"; Set-Location C:\\repo; npm.cmd run test'), 'npm');
  assert.equal(extractProgramName('chcp 65001 && git.exe status --short'), 'git');
  assert.equal(extractProgramName('pwsh -Command pnpm.ps1 build'), 'pnpm');
});

test('extractSkillName is case-insensitive for Windows NTFS', () => {
  assert.equal(extractSkillName('/Users/a/.gemini/skills/my-skill/SKILL.md'), 'my-skill');
  assert.equal(extractSkillName('C:\\Users\\a\\.gemini\\plugins\\demo\\skills\\skill.md'), 'demo');
  assert.equal(extractSkillName('/tmp/README.md'), null);
});

test('Model pricing & cost estimation tiers work accurately', () => {
  const [fIn, fCache, fOut] = getModelPricing('gemini-2.5-flash');
  assert.equal(fIn, 0.3);
  assert.equal(fCache, 0.03);
  assert.equal(fOut, 2.5);
  const cost = estimateCostUsd(1_000_000, 1_000_000, 100_000, 'gemini-2.5-flash');
  assert.ok(Math.abs(cost - (0.3 + 0.03 + 0.25)) < 1e-6);
});

test('analyzeTranscript attributes cache drops (model_switch, ttl_expired, large_injection, compaction)', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-ctx-test-'));
  const trFile = path.join(tmpDir, 'transcript.jsonl');
  try {
    const t0 = 1_700_000_000_000;
    const rows = [
      // Turn 1: cold start
      { role: 'user', content: 'start', timestamp: new Date(t0).toISOString() },
      { role: 'assistant', model: 'gemini-pro', content: 'ok', timestamp: new Date(t0 + 2000).toISOString(), usage: { input_tokens: 10000, cache_read_tokens: 40000, output_tokens: 300 } },
      // Turn 2: warm high cache (95%)
      { role: 'assistant', model: 'gemini-pro', content: 'warm', timestamp: new Date(t0 + 10000).toISOString(), usage: { input_tokens: 2500, cache_read_tokens: 47500, output_tokens: 300 } },
      // Turn 3: model_switch drop (95% -> 10%)
      { role: 'assistant', model: 'claude-sonnet', content: 'switched', timestamp: new Date(t0 + 20000).toISOString(), usage: { input_tokens: 45000, cache_read_tokens: 5000, output_tokens: 300 } },
      // Turn 4: warm again (96%)
      { role: 'assistant', model: 'claude-sonnet', content: 'warm2', timestamp: new Date(t0 + 30000).toISOString(), usage: { input_tokens: 2000, cache_read_tokens: 58000, output_tokens: 300 } },
      // Turn 5: ttl_expired (+6 min gap, 96% -> 5%)
      { role: 'assistant', model: 'claude-sonnet', content: 'after break', timestamp: new Date(t0 + 400000).toISOString(), usage: { input_tokens: 57000, cache_read_tokens: 3000, output_tokens: 300 } },
      // Turn 6: warm again (96%)
      { role: 'assistant', model: 'claude-sonnet', content: 'warm3', timestamp: new Date(t0 + 410000).toISOString(), usage: { input_tokens: 2500, cache_read_tokens: 60000, output_tokens: 300 } },
      // Turn 7: large_injection (+30k delta, 96% -> 40%)
      { role: 'assistant', model: 'claude-sonnet', content: 'big read', timestamp: new Date(t0 + 420000).toISOString(), usage: { input_tokens: 56000, cache_read_tokens: 37000, output_tokens: 300 } },
      // Turn 8: warm again (95%)
      { role: 'assistant', model: 'claude-sonnet', content: 'warm4', timestamp: new Date(t0 + 430000).toISOString(), usage: { input_tokens: 4500, cache_read_tokens: 90000, output_tokens: 300 } },
      // Turn 9: compaction (94.5k -> 25k, 95% -> 20%)
      { role: 'assistant', model: 'claude-sonnet', content: 'compacted', timestamp: new Date(t0 + 440000).toISOString(), usage: { input_tokens: 20000, cache_read_tokens: 5000, output_tokens: 300 } },
    ];
    fs.writeFileSync(trFile, rows.map((r) => JSON.stringify(r)).join('\n') + '\n', 'utf8');

    const report = analyzeTranscript(trFile, 'full', 512_000);
    assert.equal(report.available, true);
    assert.equal(report.cache_drop_count, 4);
    assert.equal(report.compaction_count, 1);
    const causes = report.cache_drop_events.map((e) => e.cause_code);
    assert.ok(causes.includes('model_switch'), `expected model_switch in ${causes}`);
    assert.ok(causes.includes('ttl_expired'), `expected ttl_expired in ${causes}`);
    assert.ok(causes.includes('large_injection'), `expected large_injection in ${causes}`);
    assert.ok(causes.includes('compaction'), `expected compaction in ${causes}`);
    for (const ev of report.cache_drop_events) {
      assert.ok(ev.lost_cache_tokens > 0);
      assert.ok(ev.cause_label.length > 0);
      assert.ok(ev.suggestion.length > 0);
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('openRo strictly enforces SQLite read-only mode (PRAGMA query_only = ON)', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-ro-test-'));
  const dbPath = path.join(tmpDir, 'sample.db');
  try {
    const rw = new DatabaseSync(dbPath);
    rw.exec("CREATE TABLE items (id INTEGER PRIMARY KEY, name TEXT); INSERT INTO items VALUES (1, 'ok');");
    rw.close();

    const ro = openRo(dbPath);
    try {
      const row = ro.prepare('SELECT name FROM items WHERE id = 1').get();
      assert.equal(row.name, 'ok');
      assert.throws(() => {
        ro.exec("INSERT INTO items VALUES (2, 'should-fail');");
      }, /readonly|read-only|attempt to write/i);
    } finally {
      ro.close();
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('searchCrossSessions handles empty query cleanly without throwing', () => {
  const res = searchCrossSessions({ query: '   ', kind: 'all', range: '7d' });
  assert.equal(res.ok, true);
  assert.equal(res.total_matches, 0);
  assert.deepEqual(res.items, []);
});

test('buildCompactDiffHunks strips shared context lines and caps large write payloads', () => {
  const { buildCompactDiffHunks } = __testables;
  const editHunks = buildCompactDiffHunks(
    {
      Target: 'line1\nline2\noldA\noldB\nline5',
      Replacement: 'line1\nline2\nnewA\nnewB\nnewC\nline5',
    },
    'edit'
  );
  assert.equal(editHunks.length, 1);
  assert.deepEqual(editHunks[0].context_before, ['line2']);
  assert.deepEqual(editHunks[0].old_lines, ['oldA', 'oldB']);
  assert.deepEqual(editHunks[0].new_lines, ['newA', 'newB', 'newC']);
  assert.deepEqual(editHunks[0].context_after, ['line5']);
  assert.equal(editHunks[0].truncated, false);

  const manyLines = Array.from({ length: 20 }, (_, i) => `const x${i} = ${i};`).join('\n');
  const writeHunks = buildCompactDiffHunks({ Content: manyLines }, 'write');
  assert.equal(writeHunks.length, 1);
  assert.equal(writeHunks[0].new_lines.length, 10);
  assert.equal(writeHunks[0].new_total, 20);
  assert.equal(writeHunks[0].truncated, true);

  assert.deepEqual(buildCompactDiffHunks({ Path: '/tmp/a.js' }, 'read'), []);
});

test('compareSessions validates inputs gracefully when session IDs are missing', () => {
  const { compareSessions } = __testables;
  const res = compareSessions('', '');
  assert.equal(res.ok, false);
  assert.deepEqual(res.metrics, []);
});

test('estimateCacheSavingsUsd computes exact dollar savings vs uncached input', () => {
  const { estimateCostUsd, estimateCacheSavingsUsd } = __testables;
  const uncached = estimateCostUsd(1_000_000, 0, 0, 'claude-sonnet-4');
  const cached = estimateCostUsd(0, 1_000_000, 0, 'claude-sonnet-4');
  const saved = estimateCacheSavingsUsd(1_000_000, 'claude-sonnet-4');
  assert.ok(saved > 0, 'Cache savings should be positive');
  assert.ok(Math.abs((cached + saved) - uncached) < 1e-6, 'cached + savings must equal uncached cost');
});

test('computeSessionHealth scores healthy vs bloated sessions and generates tailored /compact', () => {
  const { computeSessionHealth } = __testables;
  const healthy = computeSessionHealth({
    session: { title: 'Clean session' },
    stats: { failure_count: 0 },
    commands: { total: 5, failed: 0 },
    files: { items: [{ basename: 'app.js', read: 1, edit: 2, write: 0, last_idx: 10 }] },
    user_turns: [{ ttft_s: 1.5 }],
    context: {
      avg_cache_hit_rate: 0.95,
      usage_pct: 32,
      avg_tps: 180,
      turns: [{}, {}, {}],
      cache_drop_events: [],
      heaviest_steps: [],
      last_user_prompt: 'Add login endpoint',
    },
  });
  assert.ok(healthy.score >= 90, `Expected healthy score >=90, got ${healthy.score}`);
  assert.equal(healthy.grade, 'A');
  assert.equal(healthy.findings.length, 0);
  assert.ok(healthy.smart_compact_cmd.startsWith('/compact '));
  assert.ok(healthy.smart_compact_cmd.includes('app.js'));

  const bloated = computeSessionHealth({
    session: { title: 'Bloated session' },
    stats: { failure_count: 6, last_error: { idx: 99 } },
    commands: { total: 10, failed: 3 },
    files: { items: [{ basename: 'huge.html', read: 6, edit: 1, write: 0, last_idx: 88 }] },
    user_turns: [{ ttft_s: 20 }],
    context: {
      avg_cache_hit_rate: 0.42,
      usage_pct: 91,
      avg_tps: 35,
      retry_duration_sec: 160,
      turns: [{}, {}, {}],
      turns_remaining_to_80: 0,
      cache_drop_events: [{ step_index: 50, cause_code: 'model_switch', cause_label: '中途切换模型', lost_cache_tokens: 120_000 }],
      heaviest_steps: [{ step_index: 70, label: 'read_file', approx_tokens: 30_000 }],
      last_user_prompt: 'Fix CI',
    },
  });
  assert.ok(bloated.score < 55, `Expected bloated score <55, got ${bloated.score}`);
  assert.equal(bloated.grade, 'D');
  const ids = bloated.findings.map((f) => f.id);
  assert.ok(ids.includes('repeated_reads'));
  assert.ok(ids.includes('cache_drops'));
  assert.ok(ids.includes('retries_and_errors'));
  assert.ok(ids.includes('window_pressure'));
  assert.ok(ids.includes('heavy_steps'));
});
