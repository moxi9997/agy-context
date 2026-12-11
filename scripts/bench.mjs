/**
 * AGY Context — Zero-Dependency Large-Session Performance Benchmark (5,000 steps).
 * Verifies transcript parsing, cache-drop attribution, 5-dim Health Doctor, and burn-rate
 * stay comfortably under strict latency budgets across macOS / Linux / Windows.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { __testables } from '../reader.mjs';
import { computeSessionHealth } from '../core/health.mjs';
import { computeBurnRate } from '../core/burn-rate.mjs';

const STEP_COUNT = 5000;
const BUDGET_MS = 1500; // generous CI ceiling across slow shared runners; local typically < 120ms

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-bench-'));
const transcriptPath = path.join(tmpDir, 'transcript.jsonl');

try {
  const baseTs = Math.floor(Date.now() / 1000) - 3600;
  const lines = [];
  for (let i = 0; i < STEP_COUNT; i++) {
    const ts = new Date((baseTs + i) * 1000).toISOString();
    if (i % 50 === 0) {
      lines.push(JSON.stringify({
        step_index: i + 1,
        type: 'user',
        timestamp: ts,
        content: `User request turn #${i / 50 + 1}: optimize benchmark pipeline`,
      }));
    } else if (i % 10 === 0) {
      const promptTokens = 24000 + (i % 250) * 180;
      const cacheRead = Math.round(promptTokens * (i % 500 === 0 ? 0.32 : 0.94));
      lines.push(JSON.stringify({
        step_index: i + 1,
        type: 'model',
        timestamp: ts,
        model: i % 1000 === 0 ? 'gemini-3-flash' : 'gemini-3-pro-high',
        usage: {
          prompt_tokens: promptTokens,
          cache_read_tokens: cacheRead,
          output_tokens: 420,
        },
        duration_ms: 1400,
        content: 'Completed analysis step and verified outputs cleanly.',
      }));
    } else {
      lines.push(JSON.stringify({
        step_index: i + 1,
        type: 'tool',
        timestamp: ts,
        tool_name: i % 3 === 0 ? 'read_file' : 'run_command',
        content: `Tool output snippet #${i} ok`,
      }));
    }
  }
  fs.writeFileSync(transcriptPath, lines.join('\n') + '\n', 'utf8');

  const t0 = performance.now();
  const parsed = __testables.analyzeTranscript(transcriptPath, 'window', 512_000);
  const t1 = performance.now();

  const health = computeSessionHealth({
    session: { title: 'Synthetic 5,000-step Session' },
    context: parsed,
    stats: { failure_count: 1 },
    commands: { total: 400, failed: 1 },
    files: { items: [{ basename: 'reader.mjs', read: 4, edit: 2, write: 0, last_idx: 4200 }] },
    user_turns: [{ ttft_s: 1.8 }],
  });
  const t2 = performance.now();

  const burnSessions = Array.from({ length: 40 }, (_, k) => ({
    updated_ts: baseTs + 3500 - k * 300,
    total_tokens: 450_000 + k * 25_000,
    estimated_cost_usd: 0.35 + k * 0.02,
    estimated_cache_savings_usd: 1.2,
    turns: 12,
    is_running: k === 0,
  }));
  const burn = computeBurnRate(burnSessions, { windowHours: 5, nowSec: baseTs + 3600 });
  const t3 = performance.now();

  const parseMs = Math.round((t1 - t0) * 10) / 10;
  const healthMs = Math.round((t2 - t1) * 10) / 10;
  const burnMs = Math.round((t3 - t2) * 10) / 10;
  const totalMs = Math.round((t3 - t0) * 10) / 10;

  console.log(`AGY Context 5,000-Step Benchmark:`);
  console.log(`  analyzeTranscript (${STEP_COUNT} lines) : ${parseMs} ms (${parsed.turns?.length || 0} model turns, ${parsed.cache_drop_events?.length || 0} drops)`);
  console.log(`  computeSessionHealth                 : ${healthMs} ms (score ${health.score}/100 ${health.grade})`);
  console.log(`  computeBurnRate (40 sessions)        : ${burnMs} ms (${burn.tokens_per_min} tok/min, $${burn.usd_per_hour}/hr)`);
  console.log(`  Total                                : ${totalMs} ms (budget <= ${BUDGET_MS} ms)`);

  if (totalMs > BUDGET_MS) {
    console.error(`Benchmark exceeded budget: ${totalMs}ms > ${BUDGET_MS}ms`);
    process.exit(1);
  }
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
