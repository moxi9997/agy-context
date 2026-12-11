import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  buildDefaultConfigTemplate,
  initUserConfigFile,
  loadUserConfig,
  normalizeUserConfig,
} from '../core/config.mjs';
import { estimateCacheSavingsUsd, estimateCostUsd, getModelPricing } from '../core/pricing.mjs';
import { computeBurnRate } from '../core/burn-rate.mjs';
import { detectAllAdapters, registerAdapter } from '../core/adapters/index.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const CLI_PATH = path.join(REPO_ROOT, 'cli.mjs');

test('core/config normalizes user settings and scaffolds ~/.agy-context.json cleanly', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-cfg-'));
  const cfgFile = path.join(tmpDir, '.agy-context.json');
  try {
    const r1 = initUserConfigFile({ configPath: cfgFile });
    assert.equal(r1.created, true);
    const r2 = initUserConfigFile({ configPath: cfgFile });
    assert.equal(r2.created, false);

    fs.writeFileSync(cfgFile, JSON.stringify({
      currency: 'cny',
      cnyRate: 7.3,
      burnWindowHours: 6,
      budgets: { today: 20, d7: 90, d30: 300 },
      pricing: { 'my-local-model': { input: 2.0, cacheRead: 0.2, output: 12.0 } },
      ignoreWorkspaces: ['ScratchPad'],
    }), 'utf8');

    const loaded = loadUserConfig({ configPath: cfgFile, bypassCache: true });
    assert.equal(loaded.currency, 'CNY');
    assert.equal(loaded.cnyRate, 7.3);
    assert.equal(loaded.burnWindowHours, 6);
    assert.equal(loaded.budgets.today, 20);
    assert.deepEqual(loaded.ignoreWorkspaces, ['scratchpad']);
    assert.equal(loaded.pricing['my-local-model'].input, 2.0);
    assert.ok(buildDefaultConfigTemplate().includes('"burnWindowHours": 5'));
    assert.equal(normalizeUserConfig(null).currency, 'USD');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('core/pricing merges custom user model pricing overrides accurately', () => {
  const custom = { 'my-custom-pro': { input: 4.0, cacheRead: 0.4, output: 20.0 } };
  assert.deepEqual(getModelPricing('my-custom-pro-v2', custom), [4.0, 0.4, 20.0]);
  const cost = estimateCostUsd(1_000_000, 1_000_000, 500_000, 'my-custom-pro-v2', custom);
  assert.equal(Math.round(cost * 100) / 100, 14.4);
  const saved = estimateCacheSavingsUsd(1_000_000, 'my-custom-pro-v2', custom);
  assert.equal(Math.round(saved * 100) / 100, 3.6);
});

test('core/burn-rate computes rolling 5h velocity, workday projection, and budget level', () => {
  const now = 1_800_000_000;
  const sessions = [
    { updated_ts: now - 1800, total_tokens: 1_200_000, estimated_cost_usd: 4.5, estimated_cache_savings_usd: 8.2, turns: 18, is_running: true },
    { updated_ts: now - 7200, total_tokens: 900_000, estimated_cost_usd: 3.5, estimated_cache_savings_usd: 5.0, turns: 12, is_running: false },
    { updated_ts: now - 40_000, total_tokens: 9_999_999, estimated_cost_usd: 99, estimated_cache_savings_usd: 0, turns: 50, is_running: false }, // outside 5h window
  ];
  const res = computeBurnRate(sessions, { windowHours: 5, nowSec: now, dailyBudgetUsd: 10 });
  assert.equal(res.window_hours, 5);
  assert.equal(res.sessions_count, 2);
  assert.equal(res.running_count, 1);
  assert.equal(res.total_tokens, 2_100_000);
  assert.equal(res.estimated_cost_usd, 8);
  assert.equal(res.window_budget_pct, 80);
  assert.equal(res.level, 'warn');
  assert.ok(res.tokens_per_min > 0);
  assert.ok(res.usd_per_hour > 0);
  assert.ok(res.hours_to_budget_cap > 0);
});

test('core/adapters detects registered read-only telemetry adapters and supports registration', () => {
  registerAdapter({
    id: 'test-stub-adapter',
    name: 'Test Stub Adapter',
    kind: 'stub',
    detect: () => ({ available: true, rootPath: '/tmp/stub', sessionCount: 3, note: 'ok' }),
  });
  const list = detectAllAdapters();
  assert.ok(list.some((a) => a.id === 'antigravity'));
  assert.ok(list.some((a) => a.id === 'claude-code'));
  const stub = list.find((a) => a.id === 'test-stub-adapter');
  assert.equal(stub.available, true);
  assert.equal(stub.sessionCount, 3);
});

test('cli.mjs v2.2 subcommands (statusline, burn, config, adapters) emit valid JSON', () => {
  for (const args of [
    ['statusline', '--json'],
    ['burn', '--json'],
    ['config', '--json'],
    ['adapters', '--json'],
  ]) {
    const out = execFileSync(process.execPath, [CLI_PATH, ...args], { encoding: 'utf8' });
    const parsed = JSON.parse(out);
    assert.equal(typeof parsed, 'object');
    assert.ok(parsed !== null);
  }
});
