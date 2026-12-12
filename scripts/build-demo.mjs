/**
 * Zero-dependency builder for the AGY Context Dual-Surface Interactive Static Demo:
 *   1. `docs/index.html`              — Dual-Surface Live Demo Switcher Shell (Global Insights ⇄ Sidecar)
 *   2. `docs/demo/index.html`         — Sidecar Real-Time Workbench Static Demo
 *   3. `docs/demo/insights.html`      — Global Insights MCP App Host Bridge Demo (Antigravity + A/B Compare + Notes)
 *   4. `docs/demo/insights-frame.html`— Compiled Global Insights MCP App frame served cleanly inside `insights.html`
 *
 * Usage:
 *   node scripts/build-demo.mjs          # generates all 4 static demo files
 *   node scripts/build-demo.mjs --check  # verifies all 4 files match current sources
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { assembleUiHtml } from './build-ui.mjs';
import { assembleInsightsHtml } from './build-insights.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const OUT_LANDING = path.join(REPO_ROOT, 'docs', 'index.html');
const OUT_DEMO = path.join(REPO_ROOT, 'docs', 'demo', 'index.html');
const OUT_INSIGHTS_HOST = path.join(REPO_ROOT, 'docs', 'demo', 'insights.html');
const OUT_INSIGHTS_FRAME = path.join(REPO_ROOT, 'docs', 'demo', 'insights-frame.html');

function buildDemoMockScript(version) {
  return `<script>
(function () {
  const now = Math.floor(Date.now() / 1000);
  const turns = Array.from({ length: 16 }, (_, i) => {
    const step = 4 + i * 3;
    const total = 42000 + i * 16500;
    const hit = i === 7 ? 0.41 : (i === 12 ? 0.58 : 0.94 + (i % 4) * 0.01);
    const cacheRead = Math.round(total * hit);
    return {
      turn_num: Math.floor(i / 2) + 1,
      step_index: step,
      total,
      delta: i === 0 ? 42000 : 16500,
      input_tokens: total - cacheRead,
      cache_read_tokens: cacheRead,
      output_tokens: 720 + (i % 3) * 260,
      cache_hit_rate: hit,
      tps: 265 + (i % 5) * 18,
      dur_s: 4.2 + (i % 4) * 1.6,
      compacted: false,
      had_error: i === 7,
      user_prompt: i < 6 ? 'Audit SQLite read-only reader & modularize core/' : 'Add Cmd+K palette, 5h burn-rate & dual-surface interactive demo',
      in_tools: i % 2 === 0 ? ['read_file', 'run_command'] : ['edit_file'],
      tools_called: i % 2 === 0 ? ['edit_file'] : ['run_command'],
      response_preview: 'Verified 40 zero-dependency unit tests and 5,000-step benchmark (24.3ms).',
      cats: {
        system: 24000,
        tool_def: 19000,
        user: 3600 + i * 280,
        skill: 4200,
        assistant: 8500 + i * 2600,
        tool_result: Math.max(0, total - (59300 + i * 2880)),
      },
      delta_cats: { system: 0, tool_def: 0, user: 280, skill: 0, assistant: 2600, tool_result: 13620 },
    };
  });

  const steps = Array.from({ length: 48 }, (_, k) => {
    const idx = k + 1;
    const isErr = idx === 25;
    const isCmd = idx % 4 === 0;
    const isUser = idx === 1 || idx === 18 || idx === 34;
    const cat = isErr ? 'error' : (isUser ? 'user' : (idx % 2 === 0 ? 'tool' : 'model'));
    return {
      idx,
      step_type: isErr ? 17 : (isUser ? 14 : (cat === 'tool' ? 132 : 15)),
      category: cat,
      label: isErr ? '失败重试' : (isUser ? '用户输入' : (cat === 'tool' ? '工具调用' : '模型消息')),
      tool_name: isCmd ? 'run_command' : (cat === 'tool' ? (idx % 6 === 0 ? 'edit_file' : 'read_file') : ''),
      summary: isErr
        ? '429 RESOURCE_EXHAUSTED (auto-recovered after 6.2s backoff)'
        : isUser
          ? 'Modularize Antigravity context engine, 5h burn-rate & dual-surface demo'
          : isCmd
            ? 'Run zero-dependency test suite & 5,000-step benchmark'
            : cat === 'tool'
              ? 'edit_file: core/burn-rate.mjs (+64/-8 lines)'
              : 'All unit tests passed; 5,000-step benchmark completed in 23ms.',
      command: isCmd ? 'npm run check && npm test && npm run bench' : (cat === 'tool' ? 'core/burn-rate.mjs' : ''),
      detail: isErr ? 'HTTP 429 transient upstream rate limit; succeeded on retry attempt 2.' : 'Execution completed cleanly with zero warnings.',
      exit_code: isCmd ? 0 : null,
      attempt: isErr ? 2 : null,
      duration_s: isErr ? 6.2 : (isCmd ? 1.8 : 2.4),
      created_ts: now - (48 - idx) * 28,
    };
  });

  const DEMO_ACTIVITY = {
    ok: true,
    active: true,
    cache_hit: true,
    has_running: true,
    session: {
      conversation_id: 'demo-agy-context-v32',
      title: '[Interactive Demo] AGY Context v${version} Workbench',
      is_running: true,
      step_count: 48,
      workspace: 'agy-context',
    },
    sessions: [
      { conversation_id: 'demo-agy-context-v32', title: '[Interactive Demo] AGY Context v${version} Workbench', is_running: true, step_count: 48 },
      { conversation_id: 'demo-agy-refactor', title: 'Modularize core/ & Semantic Split Insights Dashboard', is_running: false, step_count: 32 },
    ],
    stats: {
      latest_step: 48,
      total_steps: 48,
      failure_count: 1,
      silence_seconds: 3,
      db_mtime: now,
      last_error: { idx: 25, summary: '429 RESOURCE_EXHAUSTED (recovered)' },
    },
    diagnostics: { items: [] },
    context: {
      available: true,
      model: 'gemini-3-pro-high',
      target_limit: 512000,
      active_context_tokens: 289500,
      usage_pct: 56.5,
      turns_remaining_to_80: 14,
      avg_delta_per_turn: 16500,
      latest_cache_hit_rate: 0.964,
      avg_cache_hit_rate: 0.918,
      cache_drop_count: 2,
      compaction_count: 0,
      cumulative_tokens: 4620000,
      total_output_tokens: 41200,
      avg_tps: 292.4,
      peak_tps: 388,
      estimated_cost_usd: 1.48,
      estimated_cache_savings_usd: 4.92,
      cache_savings_pct: 76.9,
      retry_duration_sec: 6.2,
      turns,
      breakdown: [
        { key: 'tool_result', label: '工具结果', tokens: 128400, color: '#14b8a6' },
        { key: 'assistant', label: '助手消息与思考', tokens: 56200, color: '#38bdf8' },
        { key: 'system', label: '系统提示与注入', tokens: 24000, color: '#6366f1' },
        { key: 'tool_def', label: '工具调用与参数', tokens: 19000, color: '#f59e0b' },
        { key: 'user', label: '用户消息', tokens: 7800, color: '#22c55e' },
        { key: 'skill', label: '技能注入', tokens: 4200, color: '#a855f7' },
      ],
      browser: [
        { key: 'tool_result', label: '工具结果', tokens: 128400, prev_step_delta: 4200, prev_turn_delta: 12800, color: '#14b8a6', items: [{ id: 'tr-1', step_idx: 38, title: 'read_file: reader.mjs', approx_tokens: 24600, preview: 'Read lines 1-420 of reader.mjs', content: '// Pure read-only Antigravity SQLite telemetry facade...' }] },
        { key: 'assistant', label: '助手消息与思考', tokens: 56200, prev_step_delta: 1100, prev_turn_delta: 4400, color: '#38bdf8', items: [{ id: 'as-1', step_idx: 48, title: 'Model summary #48', approx_tokens: 2100, preview: 'All unit tests passed.', content: 'All unit tests passed; 5,000-step benchmark completed in 23ms.' }] },
      ],
      cache_drop_events: [
        { step_index: 25, turn_idx: 7, prev_hit_rate: 0.95, hit_rate: 0.41, drop_pct: 54, lost_cache_tokens: 68400, cause_code: 'large_injection', cause_label: '大体积工具输出注入', detail: '单次读入完整大文件触发前缀重算。', tip: '读取大文件时建议指定 StartLine / EndLine 范围。' },
        { step_index: 40, turn_idx: 12, prev_hit_rate: 0.96, hit_rate: 0.58, drop_pct: 38, lost_cache_tokens: 42100, cause_code: 'ttl_expired', cause_label: '超过缓存 TTL 过期', detail: '两次调用间隔超过 5 分钟导致热缓存失效。', tip: '长间隔恢复会话后首轮重热属正常现象。' },
      ],
      heaviest_steps: [
        { step_index: 38, label: 'read_file', preview: 'reader.mjs (lines 1-420)', approx_tokens: 24600 },
        { step_index: 24, label: 'run_command', preview: 'npm test && npm run bench', approx_tokens: 14200 },
        { step_index: 16, label: 'edit_file', preview: 'core/burn-rate.mjs', approx_tokens: 9400 },
      ],
      timing_summary: { total_s: 142, wait_s: 18, gen_s: 74, tool_s: 43.8, retry_s: 6.2, segments: [['wait', 18], ['gen', 74], ['tool', 43.8], ['retry', 6.2]] },
      roi: {
        summary: {
          baseline_tokens: 24000,
          baseline_pct: 8.3,
          skill_tokens: 4200,
          mcp_schema_tokens: 7980,
          rule_tokens: 820,
          tool_result_tokens: 128400,
          idle_overhead_tokens: 19200,
          idle_cost_usd: 0.04,
          idle_mcp_count: 1,
          total_mcp_count: 2,
          efficiency_grade: 'B',
        },
        mcp_servers: [
          { name: 'design_refs_mcp', tool_count: 8, schema_tokens: 7870, calls: 0, status: 'idle_overhead' },
          { name: 'agy-context', tool_count: 1, schema_tokens: 110, calls: 3, status: 'used' },
        ],
        skills: [{ name: 'generative_ui', loads: 1, tokens: 4200, status: 'active' }],
        tool_roi: [
          { name: 'read_file', calls: 12, total_tokens: 62000, avg_tokens_per_call: 5166, share_pct: 21.4, status: 'moderate' },
          { name: 'run_command', calls: 6, total_tokens: 34000, avg_tokens_per_call: 5666, share_pct: 11.7, status: 'moderate' },
        ],
        repeated_files: [{ path: 'reader.mjs', basename: 'reader.mjs', reads: 5, est_wasted_tokens: 11200, last_idx: 38 }],
        black_holes: [
          {
            code: 'idle_mcp_schemas',
            severity: 'high',
            title: '1 个已启用 MCP 插件本会话 0 调用（≈7.9k schema tok）',
            title_en: '1 enabled MCP server had 0 calls (≈7.9k schema tok)',
            detail: '未调用插件：design_refs_mcp(8 tools)。每个已启用 MCP 工具的 JSON Schema 都会常驻上下文基线。',
            detail_en: 'Unused MCP server: design_refs_mcp(8 tools). Its tool schemas stay resident in the prompt baseline.',
            wasted_tokens: 7870,
            suggestion: '在 Plugins Manager 中暂时关闭当前项目不需要的 MCP 插件。',
            suggestion_en: 'Disable unused MCP plugins in Plugins Manager to reclaim baseline context tokens.',
          },
          {
            code: 'repeated_file_reads',
            severity: 'medium',
            title: '1 个文件被重复读取（最高 reader.mjs ×5 次）',
            title_en: '1 file read repeatedly (top: reader.mjs ×5)',
            detail: '估算额外消耗 ≈11.2k tokens；建议指定 StartLine/EndLine 精确范围。',
            detail_en: 'Estimated ≈11.2k redundant tokens; pass StartLine/EndLine ranges for large files.',
            wasted_tokens: 11200,
            step_idx: 38,
            suggestion: '读取大文件时指定 StartLine/EndLine 范围，或将核心接口写入项目规则。',
            suggestion_en: 'Use StartLine/EndLine ranges or document core interfaces in workspace rules.',
          },
        ],
      },
    },
    health: {
      score: 88,
      grade: 'B',
      label: '良好',
      label_en: 'Good',
      dimensions: [
        { key: 'cache', label: '缓存效率', label_en: 'Cache', score: 25, max: 30 },
        { key: 'window', label: '窗口余量', label_en: 'Headroom', score: 22, max: 25 },
        { key: 'stability', label: '稳定度', label_en: 'Stability', score: 17, max: 20 },
        { key: 'efficiency', label: '精简度', label_en: 'Lean Context', score: 14, max: 15 },
        { key: 'speed', label: '响应速度', label_en: 'Speed', score: 10, max: 10 },
      ],
      findings: [
        { id: 'cache_drops', severity: 'medium', title: '缓存跌落 2 次（主要原因：大体积工具输出注入）', title_en: '2 cache drops (top cause: large_injection)', detail: '累计估算失效 ≈110k tok；最严重一次在步骤 #25。', detail_en: 'Estimated ≈110k cached tokens invalidated; largest drop at step #25.', step_idx: 25 },
        { id: 'heavy_steps', severity: 'info', title: '存在大体积单步输出：#38 read_file（≈25k tok）', title_en: 'Heavy single-step payload: #38 read_file (≈25k tok)', detail: '建议按行号区间精准读取大文件。', detail_en: 'Read large files using targeted StartLine/EndLine ranges.', step_idx: 38 },
      ],
      smart_compact_cmd: '/compact 请压缩上下文并保留：当前目标「AGY Context v${version} 纯净专注 Antigravity 架构」；关键改动文件：burn-rate.mjs, overview.js, build-demo.mjs；保留未完成计划与关键结论。',
    },
    user_turns: [
      {
        turn_num: 1,
        created_ts: now - 420,
        trigger: 'Modularize core/ SQLite engine & add rolling 5h burn-rate + local notes',
        reply_preview: 'Extracted 10 pure-ESM core/ modules with strict PRAGMA query_only = ON.',
        total_s: 68.4, wait_s: 8.2, gen_s: 36.1, tool_s: 24.1, retry_s: 0,
        context_tokens: 184000, output_tokens: 18200, cache_hit_rate: 0.942, ttft_s: 2.1, model_s: 44.3, tps: 288, retry_count: 0,
        tools: [['edit_file', 4], ['run_command', 2], ['read_file', 2]],
        substeps: [
          { sub_num: 1, step_idx: 12, created_ms: (now - 415) * 1000, action_summary: 'edit_file: core/burn-rate.mjs', wait_s: 1.9, gen_s: 12.4, tool_s: 4.2, retry_s: 0, total_s: 18.5, model_s: 14.3, ttft_s: 1.9, tps: 294, context_tokens: 142000, output_tokens: 4100, cache_hit_rate: 0.95, reply_text: 'Built rolling 5h burn-rate & budget headroom engine.' },
          { sub_num: 2, step_idx: 24, created_ms: (now - 390) * 1000, action_summary: 'run_command: npm test && npm run bench', wait_s: 2.2, gen_s: 14.0, tool_s: 8.6, retry_s: 0, total_s: 24.8, model_s: 16.2, ttft_s: 2.2, tps: 302, context_tokens: 184000, output_tokens: 5200, cache_hit_rate: 0.94, reply_text: 'All unit tests pass; 5,000-step benchmark completed in 23ms.' },
        ],
      },
      {
        turn_num: 2,
        created_ts: now - 120,
        trigger: 'Split insights dashboard into 4 semantic modules & generate dual-surface demo',
        reply_preview: 'Created charts.js, overview.js, session-detail.js, mcp-client.js + dual-surface GitHub Pages demo.',
        total_s: 73.6, wait_s: 9.8, gen_s: 37.9, tool_s: 19.7, retry_s: 6.2,
        context_tokens: 289500, output_tokens: 23000, cache_hit_rate: 0.964, ttft_s: 1.8, model_s: 47.7, tps: 306, retry_count: 1,
        tools: [['edit_file', 3], ['run_command', 2]],
        substeps: [
          { sub_num: 1, step_idx: 38, created_ms: (now - 115) * 1000, action_summary: 'edit_file: insights/js/overview.js', wait_s: 1.8, gen_s: 18.4, tool_s: 5.5, retry_s: 6.2, total_s: 31.9, model_s: 20.2, ttft_s: 1.8, tps: 312, context_tokens: 289500, output_tokens: 6800, cache_hit_rate: 0.964, reply_text: 'Completed clean semantic split of Global Insights dashboard.' },
        ],
      },
    ],
    commands: {
      total: 4, succeeded: 4, failed: 0, total_duration_s: 6.4,
      programs: [['npm', 2], ['node', 2]],
      items: [
        { idx: 48, program: 'npm', summary: 'Run full check, test suite & benchmark', command: 'npm run check && npm test && npm run bench', exit_code: 0, duration_s: 1.8, created_ts: now - 15 },
        { idx: 36, program: 'node', summary: 'Rebuild single-file UI & dual-surface demo artifacts', command: 'npm run build', exit_code: 0, duration_s: 0.9, created_ts: now - 90 },
      ],
    },
    files: {
      unique_files: 3,
      totals: { read: 5, edit: 4, write: 2, search: 1, added_lines: 246, removed_lines: 32 },
      items: [
        {
          path: '/workspace/agy-context/core/burn-rate.mjs',
          short_path: 'core/burn-rate.mjs',
          basename: 'burn-rate.mjs',
          read: 1, edit: 1, write: 1, search: 0, added_lines: 64, removed_lines: 8, last_idx: 28,
          events: [
            {
              idx: 28, op: 'edit', tool: 'edit_file', summary: 'Compute rolling 5h velocity & budget headroom', added_lines: 64, removed_lines: 8, duration_s: 0.4, created_ts: now - 210,
              diff_hunks: [{ context_before: ['export function computeBurnRate(sessions, opts) {'], old_lines: ['  return { total_tokens: 0 };'], new_lines: ['  const tokensPerMin = Math.round(totalTokens / (activeSpanHours * 60));', '  const usdPerHour = Math.round((totalCostUsd / activeSpanHours) * 100) / 100;', '  return { tokens_per_min: tokensPerMin, usd_per_hour: usdPerHour };'], context_after: ['}'] }],
            },
          ],
        },
        {
          path: '/workspace/agy-context/insights/js/overview.js',
          short_path: 'insights/js/overview.js',
          basename: 'overview.js',
          read: 2, edit: 2, write: 0, search: 0, added_lines: 68, removed_lines: 10, last_idx: 38,
          events: [{ idx: 38, op: 'edit', tool: 'edit_file', summary: 'Semantic split of overview renderer & local note filters', added_lines: 68, removed_lines: 10, duration_s: 0.5, created_ts: now - 110, diff_hunks: [] }],
        },
        {
          path: '/workspace/agy-context/reader.mjs',
          short_path: 'reader.mjs',
          basename: 'reader.mjs',
          read: 2, edit: 1, write: 1, search: 1, added_lines: 30, removed_lines: 10, last_idx: 42,
          events: [{ idx: 42, op: 'read', tool: 'read_file', summary: 'Verify strict read-only Antigravity SQLite facade', added_lines: 0, removed_lines: 0, duration_s: 0.2, created_ts: now - 60, diff_hunks: [] }],
        },
      ],
    },
    fleet: {
      children: [{ conversation_id: 'demo-sub-verifier', title: 'v${version} Dual-Surface Browser Verifier', model: 'gemini-3-flash', step_count: 18, active_context_tokens: 48200, cumulative_tokens: 680000, estimated_cost_usd: 0.32, estimated_cache_savings_usd: 1.15, duration_sec: 46, cache_hit_rate: 0.91, is_running: false }],
      tasks: [
        { title: 'Skill / MCP Context ROI black-hole auditor', status: 'done', owner: 'coordinator' },
        { title: 'Subagent Fleet total-cost ledger tree & critical path', status: 'done', owner: 'coordinator' },
        { title: 'Dual-Surface GitHub Pages Live Demo E2E', status: 'in_progress', owner: 'verifier' },
      ],
      events: [
        { idx: 44, kind: 'delegation', actor: 'verifier', tool: 'invoke_subagent', summary: 'Delegated E2E verification across Global Insights & Sidecar Demo', created_ts: now - 45 },
      ],
      ledger: {
        totals: {
          agent_count: 3,
          running_count: 1,
          max_depth: 1,
          total_tokens: 5820000,
          total_cost_usd: 1.98,
          total_cache_savings_usd: 6.72,
          total_steps: 78,
          total_failures: 1,
          sum_agent_sec: 224,
          critical_path_sec: 188,
          parallel_saved_sec: 36,
          parallel_speedup: 1.19,
        },
        critical_path: [
          { conversation_id: 'demo-agy-context-v32', title: '[Interactive Demo] AGY Context Workbench', depth: 0, duration_sec: 142, estimated_cost_usd: 1.48, share_cost_pct: 74.7 },
          { conversation_id: 'demo-sub-verifier', title: 'Dual-Surface Browser Verifier', depth: 1, duration_sec: 46, estimated_cost_usd: 0.32, share_cost_pct: 16.2 },
        ],
        tree: {
          conversation_id: 'demo-agy-context-v32',
          title: '[Interactive Demo] AGY Context Workbench',
          depth: 0,
          is_current: true,
          is_running: true,
          step_count: 48,
          cumulative_tokens: 4620000,
          estimated_cost_usd: 1.48,
          cache_hit_rate: 0.918,
          duration_sec: 142,
          failure_count: 1,
          share_cost_pct: 74.7,
          on_critical_path: true,
          children: [
            { conversation_id: 'demo-sub-verifier', title: 'Dual-Surface Browser Verifier', depth: 1, is_current: false, is_running: false, step_count: 18, cumulative_tokens: 680000, estimated_cost_usd: 0.32, cache_hit_rate: 0.91, duration_sec: 46, failure_count: 0, share_cost_pct: 16.2, on_critical_path: true, children: [] },
            { conversation_id: 'demo-sub-researcher', title: 'Codebase Architecture Auditor', depth: 1, is_current: false, is_running: false, step_count: 12, cumulative_tokens: 520000, estimated_cost_usd: 0.18, cache_hit_rate: 0.94, duration_sec: 36, failure_count: 0, share_cost_pct: 9.1, on_critical_path: false, children: [] },
          ],
        },
      },
    },
    steps,
  };

  const origFetch = window.fetch.bind(window);
  window.fetch = function (url, init) {
    const u = String(url || '');
    if (u.startsWith('/api/activity')) {
      return Promise.resolve(new Response(JSON.stringify(DEMO_ACTIVITY), { status: 200, headers: { 'Content-Type': 'application/json' } }));
    }
    if (u.startsWith('/api/version')) {
      return Promise.resolve(new Response(JSON.stringify({ ok: true, version: '${version}', repo: 'moxi9997/agy-context', releases_url: 'https://github.com/moxi9997/agy-context/releases' }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
    }
    if (u.startsWith('/api/update/check')) {
      return Promise.resolve(new Response(JSON.stringify({ ok: true, current_version: '${version}', latest_version: '${version}', has_update: false, can_auto_apply: false }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
    }
    return origFetch(url, init);
  };
})();
</script>`;
}

export function assembleDemoHtml() {
  const pkg = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'plugin.json'), 'utf8'));
  const ver = String(pkg.version || '3.1.0');
  const uiHtml = assembleUiHtml().replace(/<script[^>]+src="\/preload\.js"[^>]*><\/script>\s*/i, '');
  const mockScript = buildDemoMockScript(ver);
  return uiHtml.replace('</head>', `${mockScript}\n</head>`);
}

export function assembleInsightsDemoHtml() {
  const pkg = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'plugin.json'), 'utf8'));
  const ver = String(pkg.version || '3.1.0');
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>AGY Context v${ver} — Global Insights Interactive Demo</title>
  <style>
    html, body { margin: 0; padding: 0; width: 100%; height: 100%; overflow: hidden; background: #0b0f17; }
    iframe { width: 100%; height: 100%; border: 0; display: block; }
  </style>
</head>
<body>
  <iframe id="insightsFrame" src="./insights-frame.html" title="AGY Context Global Insights Demo"></iframe>
  <script>
  (function () {
    const VERSION = ${JSON.stringify(ver)};
    const now = Math.floor(Date.now() / 1000);
    const fmtDate = (ts) => {
      const d = new Date(ts * 1000);
      return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    };
    const todayKey = fmtDate(now);

    const sessionsStore = [
      {
        conversation_id: 'agy-v32-release',
        title: 'AGY Context v' + VERSION + ' Pure Antigravity Architecture & Dual Demo',
        workspace: 'agy-context',
        model: 'gemini-3-pro-high',
        is_running: true,
        updated_ts: now - 120,
        date_key: todayKey,
        turn_count: 14,
        step_count: 48,
        active_context_tokens: 289500,
        usage_pct_512: 56.5,
        total_tokens: 4620000,
        cache_read_tokens: 4240000,
        output_tokens: 41200,
        cache_hit_rate: 0.918,
        estimated_cost_usd: 1.48,
        estimated_cache_savings_usd: 4.92,
        avg_tps: 292.4,
        total_sec: 142,
        failure_count: 1,
        starred: true,
        tags: ['release', 'architecture'],
        note: 'v' + VERSION + ' 专注 Antigravity 上下文观测与双面 Demo 验收通过',
        last_message: 'Verified zero-dependency test suite and 5,000-step benchmark (23ms).',
      },
      {
        conversation_id: 'agy-insights-split',
        title: 'Semantic Split of Global Insights Frontend (4 Modules)',
        workspace: 'agy-context',
        model: 'gemini-3-pro-high',
        is_running: false,
        updated_ts: now - 2400,
        date_key: todayKey,
        turn_count: 9,
        step_count: 32,
        active_context_tokens: 148000,
        usage_pct_512: 28.9,
        total_tokens: 2180000,
        cache_read_tokens: 1860000,
        output_tokens: 24600,
        cache_hit_rate: 0.853,
        estimated_cost_usd: 0.94,
        estimated_cache_savings_usd: 2.38,
        avg_tps: 264.0,
        total_sec: 118,
        failure_count: 0,
        starred: true,
        tags: ['refactor', 'ui'],
        note: 'charts.js / overview.js / session-detail.js / mcp-client.js 语义拆分完成',
        last_message: 'Replaced legacy dashboard.js with 4 clean ES modules.',
      },
      {
        conversation_id: 'agy-security-audit',
        title: 'Audit SQLite Read-Only Safety & Privacy Redaction',
        workspace: 'payments-api',
        model: 'claude-sonnet-4-6',
        is_running: false,
        updated_ts: now - 7200,
        date_key: todayKey,
        turn_count: 7,
        step_count: 26,
        active_context_tokens: 112000,
        usage_pct_512: 21.9,
        total_tokens: 1640000,
        cache_read_tokens: 1490000,
        output_tokens: 18900,
        cache_hit_rate: 0.909,
        estimated_cost_usd: 1.12,
        estimated_cache_savings_usd: 3.15,
        avg_tps: 138.5,
        total_sec: 96,
        failure_count: 0,
        starred: false,
        tags: ['security', 'audit'],
        note: 'Confirmed PRAGMA query_only = ON and zero credential reads.',
        last_message: 'Security audit complete: zero write paths or external telemetry leaks.',
      },
      {
        conversation_id: 'agy-bench-perf',
        title: 'Benchmark 5,000-Step Parser & Optimize Homebrew Formula',
        workspace: 'infra-tools',
        model: 'gemini-3-flash',
        is_running: false,
        updated_ts: now - 14400,
        date_key: todayKey,
        turn_count: 6,
        step_count: 19,
        active_context_tokens: 94000,
        usage_pct_512: 18.4,
        total_tokens: 1120000,
        cache_read_tokens: 980000,
        output_tokens: 14200,
        cache_hit_rate: 0.875,
        estimated_cost_usd: 0.42,
        estimated_cache_savings_usd: 1.24,
        avg_tps: 318.0,
        total_sec: 64,
        failure_count: 0,
        starred: false,
        tags: ['perf', 'homebrew'],
        note: '',
        last_message: 'Benchmark steady at 23ms (~215k steps/sec) on Node 24 LTS.',
      },
    ];

    function buildDaily7d(list) {
      const totalTok = list.reduce((a, s) => a + s.total_tokens, 0);
      const totalCost = list.reduce((a, s) => a + s.estimated_cost_usd, 0);
      const weights = [0.09, 0.14, 0.11, 0.17, 0.13, 0.15, 0.21];
      return weights.map((w, idx) => {
        const ts = now - (6 - idx) * 86400;
        const d = new Date(ts * 1000);
        return {
          date: fmtDate(ts),
          label: String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'),
          tokens: Math.round(totalTok * w),
          cost_usd: Math.round(totalCost * w * 100) / 100,
          sessions: idx === 6 ? list.length : Math.max(1, Math.round(list.length * w * 2)),
        };
      });
    }

    function buildHeatmap56d(list) {
      const base = Math.max(200000, list.reduce((a, s) => a + s.total_tokens, 0) / 6);
      const out = [];
      for (let i = 55; i >= 0; i--) {
        const ts = now - i * 86400;
        const d = new Date(ts * 1000);
        const wave = ((i * 7 + 3) % 11) / 10;
        out.push({
          date: fmtDate(ts),
          month: (d.getMonth() + 1) + '月',
          tokens: i === 0 ? Math.round(base * 1.4) : (i % 5 === 0 ? 0 : Math.round(base * wave)),
          sessions: i % 5 === 0 ? 0 : 1 + (i % 3),
          future: false,
        });
      }
      return out;
    }

    function buildAnalytics(range) {
      const filtered = sessionsStore;
      const totTok = filtered.reduce((a, s) => a + s.total_tokens, 0);
      const totCache = filtered.reduce((a, s) => a + s.cache_read_tokens, 0);
      const totOut = filtered.reduce((a, s) => a + s.output_tokens, 0);
      const totCost = Math.round(filtered.reduce((a, s) => a + s.estimated_cost_usd, 0) * 100) / 100;
      const totSav = Math.round(filtered.reduce((a, s) => a + s.estimated_cache_savings_usd, 0) * 100) / 100;
      const totSec = filtered.reduce((a, s) => a + s.total_sec, 0);
      const totTurns = filtered.reduce((a, s) => a + s.turn_count, 0);
      const totFail = filtered.reduce((a, s) => a + s.failure_count, 0);
      const avgHit = totTok > 0 ? totCache / totTok : 0;

      const allTags = Array.from(new Set(sessionsStore.flatMap((s) => s.tags || []))).sort();

      const projMap = new Map();
      const modelMap = new Map();
      for (const s of filtered) {
        const p = projMap.get(s.workspace) || { name: s.workspace, sessions: 0, tokens: 0, cache: 0, cost_usd: 0 };
        p.sessions++; p.tokens += s.total_tokens; p.cache += s.cache_read_tokens; p.cost_usd += s.estimated_cost_usd;
        projMap.set(s.workspace, p);

        const m = modelMap.get(s.model) || { name: s.model, turns: 0, tokens: 0, cache: 0, cost_usd: 0 };
        m.turns += s.turn_count; m.tokens += s.total_tokens; m.cache += s.cache_read_tokens; m.cost_usd += s.estimated_cost_usd;
        modelMap.set(s.model, m);
      }

      return {
        ok: true,
        range: range || '30d',
        all_tags: allTags,
        plugin_meta: { version: VERSION, releases_url: 'https://github.com/moxi9997/agy-context/releases' },
        kpi: {
          session_count: filtered.length,
          running_count: filtered.filter((s) => s.is_running).length,
          total_turns: totTurns,
          total_tokens: totTok,
          estimated_cost_usd: totCost,
          estimated_cache_savings_usd: totSav,
          cache_savings_pct: (totCost + totSav) > 0 ? Math.round((totSav / (totCost + totSav)) * 1000) / 10 : 0,
          avg_cache_hit_rate: avgHit,
          total_failures: totFail,
          total_tool_calls: filtered.length * 14,
          total_active_sec: totSec,
          model_sec: Math.round(totSec * 0.62),
          tool_sec: Math.round(totSec * 0.34),
          avg_tps: filtered.length ? Math.round(filtered.reduce((a, s) => a + s.avg_tps, 0) / filtered.length) : 0,
        },
        burn_rate: {
          window_hours: 5,
          session_count: filtered.length,
          total_tokens: totTok,
          total_cost_usd: totCost,
          tokens_per_min: Math.round(totTok / 300),
          usd_per_hour: Math.round((totCost / 5) * 100) / 100,
          projected_workday_usd: Math.round((totCost / 5) * 8 * 100) / 100,
          daily_budget_usd: 15,
          budget_pct: Math.round(((totCost / 5) * 8 / 15) * 100),
          level: 'healthy',
        },
        period_compare: { has_prev: true, deltas: { sessions_pct: 18, tokens_pct: -12, cost_pct: -16, cache_pp: 4.2, failures_pct: -50 } },
        daily_7d: buildDaily7d(filtered),
        heatmap_56d: buildHeatmap56d(filtered),
        token_breakdown: [
          { label: '缓存读取', tokens: totCache, pct: Math.round(avgHit * 100), color: '#22c55e' },
          { label: '新增输入', tokens: Math.max(0, totTok - totCache - totOut), pct: Math.max(1, Math.round(((totTok - totCache - totOut) / Math.max(1, totTok)) * 100)), color: '#38bdf8' },
          { label: '模型输出', tokens: totOut, pct: Math.max(1, Math.round((totOut / Math.max(1, totTok)) * 100)), color: '#a855f7' },
        ],
        timing_breakdown: [
          { label: '模型生成', sec: Math.round(totSec * 0.50), pct: 50, color: '#a855f7' },
          { label: '工具执行', sec: Math.round(totSec * 0.34), pct: 34, color: '#22c55e' },
          { label: '首字等待', sec: Math.round(totSec * 0.14), pct: 14, color: '#3b82f6' },
          { label: '失败重试', sec: Math.round(totSec * 0.02), pct: 2, color: '#ef4444' },
        ],
        projects: Array.from(projMap.values()).map((p) => ({ ...p, cache_hit_rate: p.tokens ? p.cache / p.tokens : 0 })),
        top_models: Array.from(modelMap.values()).map((m) => ({ ...m, pct: Math.round((m.turns / Math.max(1, totTurns)) * 100), cache_hit_rate: m.tokens ? m.cache / m.tokens : 0 })),
        top_skills: [['device-e2e-automation', 6], ['firebase-firestore', 4], ['generative_ui', 3]],
        top_tools: [['edit_file', 42], ['run_command', 31], ['read_file', 28], ['write_file', 14]],
        top_programs: [['node', 18], ['npm', 12], ['git', 9], ['gh', 4]],
        advisor: {
          ok: true,
          grade: 'B',
          avoidable_cost_usd: 1.84,
          avoidable_tokens: 720000,
          cache_drop_count: 7,
          hot_files: [
            { path: 'core/reader.mjs', basename: 'reader.mjs', reads: 14, sessions: 3, last_session_id: 'agy-v32-release' },
            { path: 'insights/js/overview.js', basename: 'overview.js', reads: 8, sessions: 2, last_session_id: 'agy-insights-split' },
          ],
          recommendations: [
            {
              id: 'cause_large_injection',
              severity: 'high',
              impact_usd: 1.42,
              target_session_id: 'agy-v32-release',
              title: '首要缓存失血源：「大体积工具输出注入」占比 57.1%（4 次）',
              title_en: 'Top cache drain: "Large tool output injection" (57.1%, 4×)',
              detail: '累计失效 ≈580k 缓存 Token，估算多花 $1.42。',
              detail_en: 'Invalidated ≈580k cached tokens (est. $1.42 extra spend).',
              action: '读取大文件加 StartLine/EndLine，长命令加 | tail -n 60 避免单步刷爆前缀。',
              action_en: 'Scope large file reads with StartLine/EndLine and pipe noisy commands through | tail -n 60.',
            },
            {
              id: 'hot_repeated_files',
              severity: 'medium',
              impact_usd: 0.42,
              target_session_id: 'agy-v32-release',
              title: '2 个核心文件跨会话被反复读取（reader.mjs(×14)、overview.js(×8)）',
              title_en: '2 core files repeatedly re-read (reader.mjs ×14, overview.js ×8)',
              detail: '估算重复读取消耗 ≈140k tokens。将核心接口摘要写入项目规则可显著省钱。',
              detail_en: 'Estimated ≈140k redundant tokens. Document core interfaces in workspace rules.',
              action: '点击下方「复制 AGENTS.md 优化规则」直接贴入项目规则。',
              action_en: 'Copy the generated AGENTS.md rule snippet below into your project workspace.',
            },
          ],
          rule_snippet: '# Context Efficiency Rules (Generated by AGY Context)\\n\\n- Always pass StartLine/EndLine when reading files > 200 lines.\\n- Pipe verbose build/test logs through | tail -n 60.\\n- Hotspot files: core/reader.mjs, insights/js/overview.js.',
        },
        sessions: filtered,
      };
    }

    function buildSessionDetail(cid) {
      const s = sessionsStore.find((x) => x.conversation_id === cid) || sessionsStore[0];
      const turns = Array.from({ length: Math.max(4, Math.min(10, s.turn_count)) }, (_, i) => {
        const total = Math.round((s.active_context_tokens * (i + 2)) / (Math.min(10, s.turn_count) + 1));
        const hit = i === 3 ? Math.max(0.42, s.cache_hit_rate - 0.35) : s.cache_hit_rate;
        return {
          turn_num: i + 1,
          step_index: (i + 1) * 3,
          total,
          delta: Math.round(s.active_context_tokens / Math.max(1, s.turn_count)),
          input_tokens: Math.round(total * (1 - hit)),
          cache_read_tokens: Math.round(total * hit),
          output_tokens: Math.round(s.output_tokens / Math.max(1, s.turn_count)),
          cache_hit_rate: hit,
          tps: s.avg_tps,
          dur_s: Math.round((s.total_sec / Math.max(1, s.turn_count)) * 10) / 10,
          user_prompt: i === 0 ? s.title : 'Continue verification & polish (' + s.workspace + ')',
          in_tools: ['read_file', 'run_command'],
          tools_called: ['edit_file'],
          response_preview: s.last_message,
          cats: {
            system: Math.round(total * 0.14),
            tool_def: Math.round(total * 0.10),
            user: Math.round(total * 0.08),
            skill: Math.round(total * 0.04),
            assistant: Math.round(total * 0.24),
            tool_result: Math.round(total * 0.40),
          },
          delta_cats: { system: 0, tool_def: 0, user: 320, skill: 0, assistant: 2200, tool_result: 8400 },
        };
      });

      return {
        ok: true,
        active: true,
        plugin_meta: { version: VERSION, releases_url: 'https://github.com/moxi9997/agy-context/releases' },
        session: {
          conversation_id: s.conversation_id,
          title: s.title,
          workspace: s.workspace,
          is_running: s.is_running,
          step_count: s.step_count,
        },
        stats: {
          latest_step: s.step_count,
          total_steps: s.step_count,
          failure_count: s.failure_count,
          silence_seconds: 8,
        },
        diagnostics: { items: [] },
        context: {
          available: true,
          model: s.model,
          target_limit: 512000,
          active_context_tokens: s.active_context_tokens,
          usage_pct: s.usage_pct_512,
          avg_cache_hit_rate: s.cache_hit_rate,
          cumulative_tokens: s.total_tokens,
          estimated_cost_usd: s.estimated_cost_usd,
          estimated_cache_savings_usd: s.estimated_cache_savings_usd,
          avg_tps: s.avg_tps,
          turns,
          breakdown: [
            { key: 'tool_result', label: '工具结果', tokens: Math.round(s.active_context_tokens * 0.40), color: '#14b8a6' },
            { key: 'assistant', label: '助手消息与思考', tokens: Math.round(s.active_context_tokens * 0.24), color: '#38bdf8' },
            { key: 'system', label: '系统提示与注入', tokens: Math.round(s.active_context_tokens * 0.14), color: '#6366f1' },
            { key: 'tool_def', label: '工具调用与参数', tokens: Math.round(s.active_context_tokens * 0.10), color: '#f59e0b' },
            { key: 'user', label: '用户消息', tokens: Math.round(s.active_context_tokens * 0.08), color: '#22c55e' },
          ],
          browser_categories: [
            {
              key: 'tool_result', label: '工具结果', color: '#14b8a6', count: 6, approx_tokens: Math.round(s.active_context_tokens * 0.40), pct: 40, delta_tokens: 8400,
              items: [{ id: 'demo-tr-1', step_idx: 12, title: 'run_command: npm test', meta: s.workspace, tokens: 12400, content: 'All unit tests passed across Antigravity SQLite & UI modules.' }],
            },
            {
              key: 'assistant', label: '助手消息与思考', color: '#38bdf8', count: 4, approx_tokens: Math.round(s.active_context_tokens * 0.24), pct: 24, delta_tokens: 2200,
              items: [{ id: 'demo-as-1', step_idx: 18, title: 'Assistant Summary', meta: s.model, tokens: 4200, content: s.last_message }],
            },
          ],
          cache_drop_events: [
            {
              step_index: 12, turn_num: 4, prev_hit_rate: s.cache_hit_rate, hit_rate: Math.max(0.42, s.cache_hit_rate - 0.35), drop_pct: 35,
              lost_cache_tokens: 48200, cause_label: '大体积工具输出注入',
              cause_detail: '单次读入大文件导致前缀缓存重算。',
              suggestion: '读取大文件时按行号范围分段读取以保持高缓存命中率。',
            },
          ],
          timing_summary: {
            total_s: s.total_sec,
            wait_s: Math.round(s.total_sec * 0.15),
            gen_s: Math.round(s.total_sec * 0.52),
            tool_s: Math.round(s.total_sec * 0.31),
            retry_s: Math.round(s.total_sec * 0.02),
            segments: [['wait', 15], ['gen', 52], ['tool', 31], ['retry', 2]],
          },
          roi: {
            summary: {
              baseline_tokens: 24000,
              baseline_pct: 9.2,
              skill_tokens: 3200,
              mcp_schema_tokens: 7980,
              rule_tokens: 820,
              tool_result_tokens: Math.round(s.active_context_tokens * 0.40),
              idle_overhead_tokens: 15800,
              idle_cost_usd: 0.04,
              idle_mcp_count: 1,
              total_mcp_count: 2,
              efficiency_grade: 'B',
            },
            mcp_servers: [
              { name: 'design_refs_mcp', tool_count: 8, schema_tokens: 7870, calls: 0, status: 'idle_overhead' },
              { name: 'agy-context', tool_count: 1, schema_tokens: 110, calls: 2, status: 'used' },
            ],
            black_holes: [
              {
                code: 'idle_mcp_schemas',
                severity: 'high',
                title: '1 个已启用 MCP 插件本会话 0 调用（≈7.9k schema tok）',
                title_en: '1 enabled MCP server had 0 calls (≈7.9k schema tok)',
                detail: '未调用插件：design_refs_mcp(8 tools)。建议暂时关闭未用插件释放基线上下文。',
                detail_en: 'Unused MCP server: design_refs_mcp(8 tools). Disable unused plugins to reclaim baseline context.',
                wasted_tokens: 7870,
                suggestion: '在 Plugins Manager 中按需启用 MCP 插件。',
                suggestion_en: 'Enable MCP plugins on demand in Plugins Manager.',
              },
            ],
          },
        },
        user_turns: turns.map((t) => ({
          turn_num: t.turn_num,
          created_ts: s.updated_ts - (turns.length - t.turn_num) * 45,
          trigger: t.user_prompt,
          reply_preview: t.response_preview,
          context_tokens: t.total,
          output_tokens: t.output_tokens,
          cache_hit_rate: t.cache_hit_rate,
          ttft_s: 1.4,
          model_s: Math.round(t.dur_s * 0.65 * 10) / 10,
          tps: t.tps,
          tool_s: Math.round(t.dur_s * 0.35 * 10) / 10,
          wait_s: 1.4,
          gen_s: Math.round(t.dur_s * 0.5 * 10) / 10,
          retry_s: 0,
          total_s: t.dur_s,
          retry_count: 0,
          failed_tools: 0,
          output_chars: 1840,
          tools: [['edit_file', 2], ['run_command', 1]],
          substeps: [
            {
              sub_num: 1, ts_ms: (s.updated_ts - 30) * 1000, action_summary: 'edit_file + npm test (' + s.workspace + ')',
              context_tokens: t.total, output_tokens: t.output_tokens, cache_hit_rate: t.cache_hit_rate,
              ttft_s: 1.4, model_s: Math.round(t.dur_s * 0.65 * 10) / 10, tps: t.tps, tool_s: Math.round(t.dur_s * 0.35 * 10) / 10,
              wait_s: 1.4, gen_s: Math.round(t.dur_s * 0.5 * 10) / 10, retry_s: 0, total_s: t.dur_s,
              reply_chars: 180, reply_text: s.last_message,
              tools: [{ idx: t.step_index, name: 'run_command', command: 'npm test', summary: 'Run tests', exit_code: 0, dur_s: 1.1 }],
            },
          ],
        })),
        steps: [
          { idx: 1, category: 'user', label: '用户输入', summary: s.title, command: '', created_ts: s.updated_ts - 180 },
          { idx: 12, category: 'tool', label: '工具调用', tool_name: 'run_command', summary: 'Run zero-dependency test suite', command: 'npm test', created_ts: s.updated_ts - 90 },
          { idx: s.step_count, category: 'model', label: '模型消息', summary: s.last_message, command: '', created_ts: s.updated_ts },
        ],
        commands: {
          total: 2, succeeded: 2, failed: 0, total_duration_s: 2.3,
          programs: [['npm', 1], ['git', 1]],
          items: [
            { idx: 12, program: 'npm', summary: 'Run unit tests (' + s.workspace + ')', command: 'npm run check && npm test', exit_code: 0, duration_s: 1.4, created_ts: s.updated_ts - 90 },
            { idx: 18, program: 'git', summary: 'Check clean diff', command: 'git status --short', exit_code: 0, duration_s: 0.9, created_ts: s.updated_ts - 30 },
          ],
        },
        files: {
          unique_files: 2,
          totals: { read: 3, edit: 2, write: 1, search: 0, added_lines: 142, removed_lines: 18 },
          items: [
            {
              path: '/workspace/' + s.workspace + '/core/burn-rate.mjs',
              short_path: 'core/burn-rate.mjs',
              basename: 'burn-rate.mjs',
              added_lines: 64, removed_lines: 8, last_idx: 14,
              events: [{ idx: 14, op: 'edit', summary: 'Compute rolling 5h velocity & budget headroom', added_lines: 64, removed_lines: 8, diff_hunks: [{ context_before: ['export function computeBurnRate(sessions) {'], old_lines: ['  return { total_tokens: 0 };'], new_lines: ['  return { tokens_per_min: tokensPerMin, usd_per_hour: usdPerHour };'], context_after: ['}'] }] }],
            },
            {
              path: '/workspace/' + s.workspace + '/insights/js/overview.js',
              short_path: 'insights/js/overview.js',
              basename: 'overview.js',
              added_lines: 30, removed_lines: 6, last_idx: 18,
              events: [{ idx: 18, op: 'edit', summary: 'Semantic split of overview renderer & local note filters', added_lines: 30, removed_lines: 6, diff_hunks: [] }],
            },
          ],
        },
        fleet: {
          parent: null,
          children: [{ conversation_id: 'agy-sub-qa', title: 'Browser QA Verifier', step_count: 16, active_context_tokens: 46000, usage_pct: 9.0, is_running: false }],
          events: [],
          ledger: {
            totals: {
              agent_count: 2,
              running_count: s.is_running ? 1 : 0,
              max_depth: 1,
              total_tokens: s.total_tokens + 620000,
              total_cost_usd: Math.round((s.estimated_cost_usd + 0.28) * 100) / 100,
              total_cache_savings_usd: Math.round((s.estimated_cache_savings_usd + 0.92) * 100) / 100,
              total_steps: s.step_count + 16,
              total_failures: s.failure_count,
              sum_agent_sec: s.total_sec + 42,
              critical_path_sec: s.total_sec + 42,
              parallel_saved_sec: 18,
              parallel_speedup: 1.15,
            },
            tree: {
              conversation_id: s.conversation_id,
              title: s.title,
              depth: 0,
              is_current: true,
              is_running: s.is_running,
              step_count: s.step_count,
              cumulative_tokens: s.total_tokens,
              estimated_cost_usd: s.estimated_cost_usd,
              cache_hit_rate: s.cache_hit_rate,
              duration_sec: s.total_sec,
              share_cost_pct: 84.1,
              on_critical_path: true,
              children: [
                { conversation_id: 'agy-sub-qa', title: 'Browser QA Verifier', depth: 1, is_current: false, is_running: false, step_count: 16, cumulative_tokens: 620000, estimated_cost_usd: 0.28, cache_hit_rate: 0.91, duration_sec: 42, share_cost_pct: 15.9, on_critical_path: true, children: [] },
              ],
            },
          },
        },
      };
    }

    function buildCompare(idA, idB) {
      const a = sessionsStore.find((x) => x.conversation_id === idA) || sessionsStore[0];
      const b = sessionsStore.find((x) => x.conversation_id === idB) || sessionsStore[1];
      const metric = (key, va, vb, higherBetter) => {
        const delta = Math.round((vb - va) * 10000) / 10000;
        const deltaPct = va !== 0 ? Math.round(((vb - va) / Math.abs(va)) * 1000) / 10 : (vb !== 0 ? 100 : 0);
        let better = 'tie';
        if (higherBetter !== null && Math.abs(vb - va) > 1e-6) {
          better = higherBetter ? (vb > va ? 'b' : 'a') : (vb < va ? 'b' : 'a');
        }
        return { key, val_a: va, val_b: vb, delta, delta_pct: deltaPct, better };
      };
      return {
        ok: true,
        a: { conversation_id: a.conversation_id, title: a.title, model: a.model, workspace: a.workspace, turn_count: a.turn_count, step_count: a.step_count },
        b: { conversation_id: b.conversation_id, title: b.title, model: b.model, workspace: b.workspace, turn_count: b.turn_count, step_count: b.step_count },
        metrics: [
          metric('total_duration_s', a.total_sec, b.total_sec, false),
          metric('avg_ttft_s', 1.4, 1.8, false),
          metric('avg_tps', a.avg_tps, b.avg_tps, true),
          metric('avg_cache_hit_rate', a.cache_hit_rate, b.cache_hit_rate, true),
          metric('cache_drop_count', a.failure_count ? 2 : 1, b.failure_count ? 2 : 1, false),
          metric('cumulative_tokens', a.total_tokens, b.total_tokens, false),
          metric('active_context_tokens', a.active_context_tokens, b.active_context_tokens, false),
          metric('estimated_cost_usd', a.estimated_cost_usd, b.estimated_cost_usd, false),
          metric('estimated_cache_savings_usd', a.estimated_cache_savings_usd, b.estimated_cache_savings_usd, true),
          metric('failure_count', a.failure_count, b.failure_count, false),
          metric('command_count', 4, 3, null),
          metric('file_count', 3, 2, null),
        ],
        summary_bullets: [
          '会话对比：' + a.model + ' vs ' + b.model,
          '缓存命中率：' + Math.round(a.cache_hit_rate * 100) + '% vs ' + Math.round(b.cache_hit_rate * 100) + '%',
        ],
      };
    }

    function runDemoSearch(args) {
      const q = String(args?.query || '').trim().toLowerCase();
      const items = [];
      for (const s of sessionsStore) {
        const hay = (s.title + ' ' + s.workspace + ' ' + s.model + ' ' + s.last_message + ' ' + (s.tags || []).join(' ')).toLowerCase();
        if (!q || hay.includes(q)) {
          items.push({
            conversation_id: s.conversation_id,
            session_title: s.title,
            workspace: s.workspace,
            idx: 12,
            kind: args?.kind && args.kind !== 'all' ? args.kind : 'command',
            summary: s.last_message,
            snippet: '$ npm run check && npm test',
            created_ts: s.updated_ts,
          });
        }
      }
      return { ok: true, query: args?.query || '', scanned_sessions: sessionsStore.length, total_matches: items.length, items };
    }

    const frame = document.getElementById('insightsFrame');
    window.addEventListener('message', (ev) => {
      const msg = ev.data;
      if (!msg || msg.jsonrpc !== '2.0') return;
      const post = (payload) => frame.contentWindow.postMessage({ jsonrpc: '2.0', ...payload }, '*');

      if (msg.method === 'ui/initialize') {
        post({
          id: msg.id,
          result: {
            protocolVersion: '2026-01-26',
            hostInfo: { name: 'AGY Context Static Demo Host', version: VERSION },
            hostCapabilities: {},
            hostContext: { theme: 'dark' },
          },
        });
        setTimeout(() => {
          post({
            method: 'ui/notifications/tool-result',
            params: { content: [], structuredContent: buildAnalytics('30d') },
          });
        }, 40);
        return;
      }

      if (msg.method === 'tools/call') {
        const name = msg.params?.name;
        const args = msg.params?.arguments || {};
        let sc = { ok: true };
        if (name === 'get_global_insights') sc = buildAnalytics(args.range);
        else if (name === 'get_session_detail') sc = buildSessionDetail(args.session);
        else if (name === 'compare_sessions') sc = buildCompare(args.session_a, args.session_b);
        else if (name === 'search_sessions') sc = runDemoSearch(args);
        else if (name === 'save_session_note') {
          const t = sessionsStore.find((s) => s.conversation_id === args.conversation_id);
          if (t) {
            if (args.starred !== undefined) t.starred = Boolean(args.starred);
            if (Array.isArray(args.tags)) t.tags = args.tags;
            if (args.note !== undefined) t.note = String(args.note);
          }
          sc = { ok: true, saved: true };
        } else if (name === 'check_update') {
          sc = { ok: true, current_version: VERSION, latest_version: VERSION, has_update: false, can_auto_apply: false, releases_url: 'https://github.com/moxi9997/agy-context/releases' };
        }
        post({ id: msg.id, result: { content: [], structuredContent: sc } });
      }
    });
  })();
  </script>
</body>
</html>
`;
}

export function assembleLandingHtml() {
  const pkg = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'plugin.json'), 'utf8'));
  const ver = String(pkg.version || '3.1.0');
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>AGY Context v${ver} — Live Interactive Dual-Surface Demo</title>
  <style>
    :root {
      --bg: #070b12;
      --bar: rgba(13, 19, 31, 0.92);
      --border: rgba(148, 163, 184, 0.16);
      --text: #e2e8f0;
      --muted: #94a3b8;
      --cyan: #38bdf8;
      --green: #22c55e;
    }
    * { box-sizing: border-box; }
    html, body {
      margin: 0; padding: 0; width: 100%; height: 100%; overflow: hidden;
      background: var(--bg); color: var(--text);
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    }
    .shell { display: flex; flex-direction: column; width: 100%; height: 100%; }
    .demo-bar {
      height: 46px; flex: 0 0 46px; padding: 0 14px;
      display: flex; align-items: center; justify-content: space-between; gap: 12px;
      background: var(--bar); border-bottom: 1px solid var(--border);
      backdrop-filter: blur(12px);
    }
    .brand { display: flex; align-items: center; gap: 8px; font-size: 13px; font-weight: 700; white-space: nowrap; }
    .dot { width: 8px; height: 8px; border-radius: 50%; background: var(--green); box-shadow: 0 0 10px rgba(34, 197, 94, 0.7); }
    .ver {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11px; font-weight: 600;
      padding: 2px 7px; border-radius: 999px; color: var(--cyan);
      background: rgba(56, 189, 248, 0.12); border: 1px solid rgba(56, 189, 248, 0.32);
    }
    .switcher {
      display: inline-flex; padding: 3px; border-radius: 9px;
      background: rgba(15, 23, 42, 0.9); border: 1px solid var(--border); gap: 3px;
    }
    .sw-btn {
      border: 0; background: transparent; color: var(--muted); cursor: pointer;
      padding: 5px 13px; border-radius: 6px; font-size: 12px; font-weight: 600;
      transition: background 0.15s ease, color 0.15s ease;
    }
    .sw-btn:hover { color: var(--text); }
    .sw-btn.active {
      background: linear-gradient(135deg, rgba(56, 189, 248, 0.22), rgba(168, 85, 247, 0.22));
      color: #f8fafc; box-shadow: inset 0 0 0 1px rgba(56, 189, 248, 0.35);
    }
    .meta { display: flex; align-items: center; gap: 10px; font-size: 11.5px; color: var(--muted); }
    .meta a {
      color: var(--text); text-decoration: none; font-weight: 600;
      padding: 4px 10px; border-radius: 6px; border: 1px solid var(--border);
      background: rgba(30, 41, 59, 0.6);
    }
    .meta a:hover { border-color: var(--cyan); color: var(--cyan); }
    @media (max-width: 780px) { .hide-sm { display: none; } }
    .stage { position: relative; flex: 1; min-height: 0; }
    .stage iframe {
      position: absolute; inset: 0; width: 100%; height: 100%; border: 0;
      opacity: 0; pointer-events: none; transition: opacity 0.16s ease;
    }
    .stage iframe.active { opacity: 1; pointer-events: auto; }
  </style>
</head>
<body>
  <div class="shell">
    <header class="demo-bar">
      <div class="brand">
        <span class="dot"></span>
        <span>AGY Context</span>
        <span class="ver">v${ver}</span>
        <span class="hide-sm" style="font-size:11.5px;font-weight:400;color:var(--muted)">Interactive Demo · Antigravity Context Observability</span>
      </div>
      <div class="switcher" role="tablist" aria-label="Surface Switcher">
        <button class="sw-btn active" id="btnViewInsights" data-surface="insights" type="button">⚡ Global Insights 大盘</button>
        <button class="sw-btn" id="btnViewSidecar" data-surface="sidecar" type="button">🛠 Sidecar 实时工作台</button>
      </div>
      <div class="meta">
        <span class="hide-sm">Zero Deps · Local Read-Only</span>
        <a href="https://github.com/moxi9997/agy-context" target="_blank" rel="noreferrer">GitHub ↗</a>
      </div>
    </header>
    <main class="stage">
      <iframe id="frameInsights" class="active" src="./demo/insights.html" title="AGY Context Global Insights Demo"></iframe>
      <iframe id="frameSidecar" src="./demo/index.html" title="AGY Context Sidecar Workbench Demo"></iframe>
    </main>
  </div>
  <script>
    (function () {
      const btnInsights = document.getElementById('btnViewInsights');
      const btnSidecar = document.getElementById('btnViewSidecar');
      const frameInsights = document.getElementById('frameInsights');
      const frameSidecar = document.getElementById('frameSidecar');

      function setSurface(mode) {
        const isSidecar = mode === 'sidecar';
        btnInsights.classList.toggle('active', !isSidecar);
        btnSidecar.classList.toggle('active', isSidecar);
        frameInsights.classList.toggle('active', !isSidecar);
        frameSidecar.classList.toggle('active', isSidecar);
      }

      const params = new URLSearchParams(window.location.search);
      if (params.get('view') === 'sidecar') setSurface('sidecar');

      btnInsights.addEventListener('click', () => setSurface('insights'));
      btnSidecar.addEventListener('click', () => setSurface('sidecar'));
    })();
  </script>
</body>
</html>
`;
}

export function assembleAllDemoFiles() {
  return [
    { outPath: OUT_LANDING, rel: 'docs/index.html', content: assembleLandingHtml() },
    { outPath: OUT_DEMO, rel: 'docs/demo/index.html', content: assembleDemoHtml() },
    { outPath: OUT_INSIGHTS_HOST, rel: 'docs/demo/insights.html', content: assembleInsightsDemoHtml() },
    { outPath: OUT_INSIGHTS_FRAME, rel: 'docs/demo/insights-frame.html', content: assembleInsightsHtml() },
  ];
}

const isCli = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isCli) {
  const checkOnly = process.argv.includes('--check');
  const files = assembleAllDemoFiles();
  if (checkOnly) {
    for (const f of files) {
      const existing = fs.existsSync(f.outPath)
        ? fs.readFileSync(f.outPath, 'utf8').replace(/\r\n/g, '\n')
        : '';
      if (existing !== f.content) {
        console.error(`${f.rel} is out of sync. Run: node scripts/build-demo.mjs`);
        process.exit(1);
      }
    }
    console.log(`All ${files.length} static demo files are up-to-date.`);
  } else {
    for (const f of files) {
      fs.mkdirSync(path.dirname(f.outPath), { recursive: true });
      fs.writeFileSync(f.outPath, f.content, 'utf8');
    }
    console.log(`Built ${files.length} dual-surface demo files successfully (${files.map((f) => `${f.rel}:${f.content.length}`).join(', ')}).`);
  }
}
