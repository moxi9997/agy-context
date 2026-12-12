import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { computeContextRoi, scanAntigravityInventory } from '../core/context-roi.mjs';
import { buildFleetLedger } from '../core/fleet-ledger.mjs';
import { computeGlobalAdvisor } from '../core/advisor.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const CLI_PATH = path.join(REPO_ROOT, 'cli.mjs');

test('core/context-roi audits idle MCP server schemas, reloaded skills & repeated file reads', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-roi-'));
  const mcpDir = path.join(tmpDir, 'mcp', 'heavy_mcp');
  const rulesDir = path.join(tmpDir, 'cfg', 'plugins', 'demo-plugin', 'rules');
  fs.mkdirSync(mcpDir, { recursive: true });
  fs.mkdirSync(rulesDir, { recursive: true });
  fs.writeFileSync(path.join(mcpDir, 'search_screens.json'), JSON.stringify({ name: 'search_screens', description: 'x'.repeat(12000) }), 'utf8');
  fs.writeFileSync(path.join(mcpDir, 'get_flow.json'), JSON.stringify({ name: 'get_flow', description: 'y'.repeat(12000) }), 'utf8');
  fs.writeFileSync(path.join(rulesDir, 'AGENTS.md'), '# Demo Rule\n' + 'rule '.repeat(400), 'utf8');

  try {
    const inv = scanAntigravityInventory({ appDataDir: tmpDir, configDir: path.join(tmpDir, 'cfg'), bypassCache: true });
    assert.equal(inv.mcp_servers.length, 1);
    assert.equal(inv.mcp_servers[0].tool_count, 2);
    assert.ok(inv.total_mcp_schema_tokens > 5000);
    assert.equal(inv.rules.length, 1);

    const roi = computeContextRoi(
      {
        context: {
          model: 'gemini-3-pro-high',
          active_context_tokens: 120000,
          tool_counts: [['run_command', 8], ['read_file', 6]],
          skills_loaded: [['compose-preview', 2]],
          browser_categories: [
            { key: 'system', approx_tokens: 24000, items: [] },
            { key: 'skill', approx_tokens: 4500, items: [{ title: 'compose-preview', tokens: 4500 }] },
            { key: 'tool_def', approx_tokens: 8000, items: [{ title: 'run_command', count: 8, tokens: 3000 }] },
            { key: 'tool_result', approx_tokens: 48000, items: [{ title: 'run_command: npm test', tokens: 45000 }] },
          ],
        },
        files: {
          items: [{ path: '/app/reader.mjs', short_path: 'reader.mjs', basename: 'reader.mjs', read: 5, last_idx: 22 }],
        },
        steps: [],
      },
      { inventory: inv },
    );

    assert.equal(roi.summary.idle_mcp_count, 1);
    assert.ok(roi.black_holes.some((b) => b.code === 'idle_mcp_schemas'));
    assert.ok(roi.black_holes.some((b) => b.code === 'repeated_file_reads'));
    assert.ok(roi.black_holes.some((b) => b.code === 'heavy_tool_drain'));
    assert.ok(roi.black_holes.some((b) => b.code === 'reloaded_skills'));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('core/fleet-ledger rolls up nested subagent costs, shares, critical path & parallel speedup', () => {
  const tree = {
    conversation_id: 'root-1',
    title: 'Main Coordinator',
    step_count: 40,
    cumulative_tokens: 2_000_000,
    estimated_cost_usd: 1.5,
    estimated_cache_savings_usd: 4.0,
    duration_sec: 100,
    cache_hit_rate: 0.92,
    failure_count: 1,
    children: [
      {
        conversation_id: 'sub-fast',
        title: 'Fast Researcher',
        step_count: 15,
        cumulative_tokens: 500_000,
        estimated_cost_usd: 0.3,
        estimated_cache_savings_usd: 1.0,
        duration_sec: 40,
        cache_hit_rate: 0.88,
        failure_count: 0,
        children: [],
      },
      {
        conversation_id: 'sub-slow',
        title: 'Browser Verifier',
        step_count: 25,
        cumulative_tokens: 1_500_000,
        estimated_cost_usd: 1.2,
        estimated_cache_savings_usd: 2.5,
        duration_sec: 120,
        cache_hit_rate: 0.85,
        failure_count: 2,
        children: [
          {
            conversation_id: 'sub-grand',
            title: 'Nested Helper',
            step_count: 10,
            cumulative_tokens: 400_000,
            estimated_cost_usd: 0.5,
            estimated_cache_savings_usd: 0.5,
            duration_sec: 60,
            cache_hit_rate: 0.80,
            failure_count: 0,
            children: [],
          },
        ],
      },
    ],
  };

  const ledger = buildFleetLedger(tree, 'root-1');
  assert.equal(ledger.totals.agent_count, 4);
  assert.equal(ledger.totals.max_depth, 2);
  assert.equal(ledger.totals.total_tokens, 4_400_000);
  assert.equal(ledger.totals.total_cost_usd, 3.5);
  assert.equal(ledger.totals.total_cache_savings_usd, 8.0);
  assert.equal(ledger.totals.critical_path_sec, 280); // 100 + 120 + 60
  assert.equal(ledger.totals.parallel_saved_sec, 40); // 320 - 280
  assert.ok(ledger.totals.parallel_speedup > 1.1);
  assert.deepEqual(
    ledger.critical_path.map((n) => n.conversation_id),
    ['root-1', 'sub-slow', 'sub-grand'],
  );
  assert.equal(ledger.top_cost_agent.conversation_id, 'sub-slow');
  assert.equal(ledger.top_bottleneck_agent.conversation_id, 'sub-slow');
});

test('core/advisor quantifies avoidable spend, hot files & generates AGENTS.md rule snippet', () => {
  const adv = computeGlobalAdvisor({
    sessions: [
      { conversation_id: 's1', title: 'Heavy Session', model: 'gemini-3-pro-high', usage_pct_512: 88, active_context_tokens: 450000, estimated_cost_usd: 3.2, failure_count: 5 },
      { conversation_id: 's2', title: 'Clean Session', model: 'gemini-3-pro-high', usage_pct_512: 32, active_context_tokens: 160000, estimated_cost_usd: 0.8, failure_count: 0 },
    ],
    cacheDrops: [
      { conversation_id: 's1', session_title: 'Heavy Session', model: 'gemini-3-pro-high', cause_code: 'large_injection', lost_cache_tokens: 400_000 },
      { conversation_id: 's1', session_title: 'Heavy Session', model: 'gemini-3-pro-high', cause_code: 'large_injection', lost_cache_tokens: 300_000 },
      { conversation_id: 's1', session_title: 'Heavy Session', model: 'gemini-3-pro-high', cause_code: 'compaction', lost_cache_tokens: 200_000 },
    ],
    hotFiles: [
      { path: 'core/reader.mjs', basename: 'reader.mjs', reads: 12, sessions: 2, last_session_id: 's1' },
    ],
    models: [{ name: 'gemini-3-pro-high', turns: 20 }],
  });

  assert.equal(adv.ok, true);
  assert.ok(adv.avoidable_cost_usd > 0.5);
  assert.equal(adv.top_drop_cause.code, 'large_injection');
  assert.equal(adv.bloated_sessions.length, 1);
  assert.equal(adv.retry_sessions.length, 1);
  assert.equal(adv.hot_files.length, 1);
  assert.ok(adv.recommendations.length >= 3);
  assert.match(adv.rule_snippet, /Context Efficiency Rules/);
  assert.match(adv.rule_snippet, /core\/reader\.mjs/);
});

test('cli.mjs v3.3 subcommands (roi, fleet, advise) emit valid JSON cleanly', () => {
  for (const args of [
    ['roi', '--json'],
    ['fleet', '--json'],
    ['advise', '--json'],
  ]) {
    const out = execFileSync(process.execPath, [CLI_PATH, ...args], { encoding: 'utf8' });
    const parsed = JSON.parse(out);
    assert.equal(typeof parsed, 'object');
    assert.ok(parsed !== null);
  }
});
