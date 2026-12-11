import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createJsonlAgentAdapter, readJsonlSessionDetail } from '../core/adapters/jsonl-agent.mjs';
import { readExternalSessionDetail, registerAdapter, searchExternalSessions } from '../core/adapters/index.mjs';
import { compareSessions } from '../reader.mjs';
import { assembleAllDemoFiles } from '../scripts/build-demo.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');

function makeTempFixtures() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-v31-test-'));

  const codexFile = path.join(dir, 'codex-session.jsonl');
  const codexLines = [
    { type: 'session_meta', timestamp: '2026-12-10T10:00:00Z', payload: { id: 'v31-cx-1', cwd: '/work/demo-app', context_window: 258400 } },
    { type: 'turn_context', timestamp: '2026-12-10T10:00:01Z', payload: { model: 'gpt-5-codex', cwd: '/work/demo-app' } },
    { type: 'response_item', timestamp: '2026-12-10T10:00:02Z', payload: { type: 'message', role: 'user', content: [{ type: 'input_text', text: 'Optimize sqlite query performance' }] } },
    { type: 'response_item', timestamp: '2026-12-10T10:00:04Z', payload: { type: 'function_call', name: 'exec_command', arguments: JSON.stringify({ cmd: 'npm test -- sqlite' }) } },
    { type: 'response_item', timestamp: '2026-12-10T10:00:05Z', payload: { type: 'function_call', name: 'edit_file', arguments: JSON.stringify({ path: '/work/demo-app/core/sqlite.mjs' }) } },
    { type: 'event_msg', timestamp: '2026-12-10T10:00:08Z', payload: { type: 'token_count', info: { model_context_window: 258400, total_token_usage: { input_tokens: 180000, cached_input_tokens: 150000, output_tokens: 4200 }, last_token_usage: { input_tokens: 90000, cached_input_tokens: 75000, output_tokens: 2100 } } } },
    { type: 'event_msg', timestamp: '2026-12-10T10:00:10Z', payload: { type: 'task_complete', duration_ms: 8200, time_to_first_token_ms: 1400, last_agent_message: 'Optimized SQLite read-only index lookup.' } },
  ];
  fs.writeFileSync(codexFile, codexLines.map((o) => JSON.stringify(o)).join('\n') + '\n', 'utf8');

  const geminiFile = path.join(dir, 'session-2026-12-10-v31.json');
  const geminiObj = {
    sessionId: 'v31-gem-1',
    cwd: '/work/demo-app',
    messages: [
      { type: 'user', timestamp: '2026-12-10T11:00:00Z', content: 'Benchmark protobuf parser speed' },
      {
        type: 'gemini',
        timestamp: '2026-12-10T11:00:06Z',
        model: 'gemini-2.5-pro',
        content: 'Benchmark completed in 24ms for 5,000 steps.',
        tokens: { input: 62000, cached: 54000, output: 1800, thoughts: 400 },
        toolCalls: [
          { name: 'run_shell_command', args: { command: 'node scripts/bench.mjs' } },
          { name: 'read_file', args: { file_path: '/work/demo-app/core/protobuf.mjs' } },
        ],
      },
    ],
  };
  fs.writeFileSync(geminiFile, JSON.stringify(geminiObj, null, 2), 'utf8');

  const claudeFile = path.join(dir, 'claude-session.jsonl');
  const claudeLines = [
    { type: 'user', sessionId: 'v31-cc-1', cwd: '/work/demo-app', timestamp: '2026-12-10T12:00:00Z', message: { role: 'user', content: 'Review security rules and permissions' } },
    {
      type: 'assistant',
      sessionId: 'v31-cc-1',
      cwd: '/work/demo-app',
      timestamp: '2026-12-10T12:00:05Z',
      message: {
        model: 'claude-sonnet-4-6',
        content: [
          { type: 'text', text: 'Verified read-only SQLite invariants.' },
          { type: 'tool_use', name: 'Bash', input: { command: 'npm run check' } },
          { type: 'tool_use', name: 'Read', input: { file_path: '/work/demo-app/SECURITY.md' } },
        ],
        usage: { input_tokens: 14000, cache_read_input_tokens: 96000, cache_creation_input_tokens: 4000, output_tokens: 2400 },
      },
    },
  ];
  fs.writeFileSync(claudeFile, claudeLines.map((o) => JSON.stringify(o)).join('\n') + '\n', 'utf8');

  return { dir, codexFile, geminiFile, claudeFile };
}

test('readJsonlSessionDetail extracts full turns, steps, commands, files & health for Codex, Claude & Gemini CLI', () => {
  const { dir, codexFile, geminiFile, claudeFile } = makeTempFixtures();
  try {
    const cx = readJsonlSessionDetail(codexFile, 'codex');
    assert.equal(cx.ok, true);
    assert.equal(cx.session.conversation_id, 'codex:v31-cx-1');
    assert.equal(cx.session.source, 'codex');
    assert.equal(cx.context.turns.length, 1);
    assert.equal(cx.commands.total, 1);
    assert.equal(cx.files.unique_files, 1);
    assert.ok(cx.health && cx.health.score >= 0 && cx.health.score <= 100);

    const gem = readJsonlSessionDetail(geminiFile, 'gemini-cli');
    assert.equal(gem.ok, true);
    assert.equal(gem.session.conversation_id, 'gemini-cli:v31-gem-1');
    assert.equal(gem.session.source, 'gemini-cli');
    assert.equal(gem.context.model, 'gemini-2.5-pro');
    assert.equal(gem.commands.total, 1);
    assert.equal(gem.files.unique_files, 1);
    assert.ok(gem.steps.length >= 2);

    const cc = readJsonlSessionDetail(claudeFile, 'claude-code');
    assert.equal(cc.ok, true);
    assert.equal(cc.session.conversation_id, 'claude-code:v31-cc-1');
    assert.equal(cc.session.source, 'claude-code');
    assert.equal(cc.commands.total, 1);
    assert.equal(cc.files.unique_files, 1);
    assert.ok(cc.context.avg_cache_hit_rate > 0.8);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('cross-agent detail lookup, search & A/B compare work seamlessly across external adapters', () => {
  const { dir } = makeTempFixtures();
  const codexSub = path.join(dir, 'cx');
  const gemSub = path.join(dir, 'gem');
  fs.mkdirSync(codexSub, { recursive: true });
  fs.mkdirSync(gemSub, { recursive: true });
  fs.renameSync(path.join(dir, 'codex-session.jsonl'), path.join(codexSub, 'codex-session.jsonl'));
  fs.renameSync(path.join(dir, 'session-2026-12-10-v31.json'), path.join(gemSub, 'session-2026-12-10-v31.json'));

  const cxAdapter = createJsonlAgentAdapter({ id: 'test-codex', name: 'Test Codex', rootDir: codexSub, exts: ['.jsonl'] });
  const gemAdapter = createJsonlAgentAdapter({ id: 'test-gemini', name: 'Test Gemini', rootDir: gemSub, exts: ['.json', '.jsonl'] });

  registerAdapter(cxAdapter);
  registerAdapter(gemAdapter);

  try {
    const detA = readExternalSessionDetail('test-codex:v31-cx-1');
    const detB = readExternalSessionDetail('test-gemini:v31-gem-1');
    assert.ok(detA && detA.ok);
    assert.ok(detB && detB.ok);

    const hits = searchExternalSessions({ query: 'sqlite', source: 'test-codex', cutoffSec: 0, limit: 10 });
    assert.ok(hits.items.length >= 1);
    assert.equal(hits.items[0].source, 'test-codex');

    const cmp = compareSessions('test-codex:v31-cx-1', 'test-gemini:v31-gem-1');
    assert.equal(cmp.ok, true);
    assert.equal(cmp.metrics.length, 12);
    assert.equal(cmp.a.conversation_id, 'test-codex:v31-cx-1');
    assert.equal(cmp.b.conversation_id, 'test-gemini:v31-gem-1');
  } finally {
    // Cleanup temporary test adapters by leaving empty dirs and removing files
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('insights/js semantic split removes legacy dashboard.js and keeps chart tooltips strictly disabled', () => {
  assert.equal(fs.existsSync(path.join(REPO_ROOT, 'insights', 'js', 'dashboard.js')), false);
  for (const mod of ['charts.js', 'overview.js', 'session-detail.js', 'mcp-client.js']) {
    const fullPath = path.join(REPO_ROOT, 'insights', 'js', mod);
    assert.equal(fs.existsSync(fullPath), true, `Expected insights/js/${mod} to exist`);
  }
  const overviewSrc = fs.readFileSync(path.join(REPO_ROOT, 'insights', 'js', 'overview.js'), 'utf8');
  assert.doesNotMatch(overviewSrc, /class="d7-col[^"]*"[^>]*title=/);
  assert.doesNotMatch(overviewSrc, /class="hm-sq[^"]*"[^>]*title=/);
  assert.doesNotMatch(overviewSrc, /agy-tip/);
});

test('all 4 dual-surface GitHub Pages demo files are freshly built and in sync', () => {
  const files = assembleAllDemoFiles();
  assert.equal(files.length, 4);
  for (const f of files) {
    assert.equal(fs.existsSync(f.outPath), true, `${f.rel} should exist`);
    const actual = fs.readFileSync(f.outPath, 'utf8').replace(/\r\n/g, '\n');
    assert.equal(actual, f.content, `${f.rel} should match freshly assembled output`);
  }
  const sidecarDemo = fs.readFileSync(path.join(REPO_ROOT, 'docs', 'demo', 'index.html'), 'utf8');
  assert.doesNotMatch(sidecarDemo, /src="\/preload\.js"/);
});
