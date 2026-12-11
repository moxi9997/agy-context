/**
 * Zero-dependency builder for the Zero-Install Interactive Static Demo (`docs/demo/index.html`).
 * Wraps freshly compiled `ui.html` with an in-memory read-only telemetry mock so anyone can
 * experience AGY Context directly in a browser (e.g. GitHub Pages) with zero installation.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { assembleUiHtml } from './build-ui.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const OUT_DEMO = path.join(REPO_ROOT, 'docs', 'demo', 'index.html');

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
      user_prompt: i < 6 ? 'Audit SQLite read-only reader & modularize core/' : 'Add Cmd+K palette, burn-rate & interactive HTML export',
      in_tools: i % 2 === 0 ? ['read_file', 'run_command'] : ['edit_file'],
      tools_called: i % 2 === 0 ? ['edit_file'] : ['run_command'],
      response_preview: 'Verified all 31 zero-dependency unit tests and 5,000-step benchmark (24.3ms).',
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
          ? 'Modularize core/ engine and add 5h burn-rate + Cmd+K palette'
          : isCmd
            ? 'Run zero-dependency test suite & 5,000-step benchmark'
            : cat === 'tool'
              ? 'edit_file: core/burn-rate.mjs (+64/-8 lines)'
              : 'All 31 tests passed in 750ms; 5,000-step benchmark completed in 24.3ms.',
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
      conversation_id: 'demo-agy-context-v22',
      title: '[Interactive Demo] AGY Context v${version} Workbench',
      is_running: true,
      step_count: 48,
      workspace: 'agy-context',
    },
    sessions: [
      { conversation_id: 'demo-agy-context-v22', title: '[Interactive Demo] AGY Context v${version} Workbench', is_running: true, step_count: 48 },
      { conversation_id: 'demo-prev-refactor', title: 'Modularize core/ & De-minify Insights Dashboard', is_running: false, step_count: 84 },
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
        { key: 'tool_result', label: '工具结果', tokens: 128400, prev_step_delta: 4200, prev_turn_delta: 12800, color: '#14b8a6', items: [{ id: 'tr-1', step_idx: 38, title: 'read_file: reader.mjs', approx_tokens: 24600, preview: 'Read lines 1-420 of reader.mjs', content: '// Pure read-only SQLite facade...' }] },
        { key: 'assistant', label: '助手消息与思考', tokens: 56200, prev_step_delta: 1100, prev_turn_delta: 4400, color: '#38bdf8', items: [{ id: 'as-1', step_idx: 48, title: 'Model summary #48', approx_tokens: 2100, preview: 'All 31 tests passed in 750ms.', content: 'All 31 tests passed in 750ms; 5,000-step benchmark completed in 24.3ms.' }] },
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
    },
    health: {
      score: 86,
      grade: 'B',
      label: '良好',
      label_en: 'Good',
      dimensions: [
        { key: 'cache', label: '缓存效率', label_en: 'Cache', score: 24, max: 30 },
        { key: 'window', label: '窗口余量', label_en: 'Headroom', score: 21, max: 25 },
        { key: 'stability', label: '稳定度', label_en: 'Stability', score: 17, max: 20 },
        { key: 'efficiency', label: '精简度', label_en: 'Lean Context', score: 14, max: 15 },
        { key: 'speed', label: '响应速度', label_en: 'Speed', score: 10, max: 10 },
      ],
      findings: [
        { id: 'cache_drops', severity: 'medium', title: '缓存跌落 2 次（主要原因：大体积工具输出注入）', title_en: '2 cache drops (top cause: large_injection)', detail: '累计估算失效 ≈110k tok；最严重一次在步骤 #25。', detail_en: 'Estimated ≈110k cached tokens invalidated; largest drop at step #25.', step_idx: 25 },
        { id: 'heavy_steps', severity: 'info', title: '存在大体积单步输出：#38 read_file（≈25k tok）', title_en: 'Heavy single-step payload: #38 read_file (≈25k tok)', detail: '建议按行号区间精准读取大文件。', detail_en: 'Read large files using targeted StartLine/EndLine ranges.', step_idx: 38 },
      ],
      smart_compact_cmd: '/compact 请压缩上下文并保留：当前目标「AGY Context v${version} 模块化与交互打磨」；关键改动文件：burn-rate.mjs, config.mjs, dashboard.js；保留未完成计划、关键结论与报错根因，丢弃已完成的中间读文件全文与历史重试日志。',
    },
    user_turns: [
      {
        turn_num: 1,
        created_ts: now - 420,
        trigger: 'Modularize core/ engine and add 5h burn-rate + Cmd+K palette',
        reply_preview: 'Split reader.mjs into 8 cohesive core/ modules and verified 31/31 tests.',
        total_s: 68.4, wait_s: 8.2, gen_s: 36.1, tool_s: 24.1, retry_s: 0,
        context_tokens: 184000, output_tokens: 18200, cache_hit_rate: 0.942, ttft_s: 2.1, model_s: 44.3, tps: 288, retry_count: 0,
        tools: [['edit_file', 4], ['run_command', 2], ['read_file', 2]],
        substeps: [
          { sub_num: 1, step_idx: 12, created_ms: (now - 415) * 1000, action_summary: 'edit_file: core/burn-rate.mjs', wait_s: 1.9, gen_s: 12.4, tool_s: 4.2, retry_s: 0, total_s: 18.5, model_s: 14.3, ttft_s: 1.9, tps: 294, context_tokens: 142000, output_tokens: 4100, cache_hit_rate: 0.95, reply_text: 'Created rolling 5h burn-rate engine in core/burn-rate.mjs.' },
          { sub_num: 2, step_idx: 24, created_ms: (now - 390) * 1000, action_summary: 'run_command: npm test && npm run bench', wait_s: 2.2, gen_s: 14.0, tool_s: 8.6, retry_s: 0, total_s: 24.8, model_s: 16.2, ttft_s: 2.2, tps: 302, context_tokens: 184000, output_tokens: 5200, cache_hit_rate: 0.94, reply_text: 'All 31 unit tests pass; 5,000-step benchmark completed in 24.3ms.' },
        ],
      },
      {
        turn_num: 2,
        created_ts: now - 120,
        trigger: 'Polish interactions & generate zero-install static browser demo',
        reply_preview: 'Added sliding GPU tab ink bar, draggable split resizers, and static demo.',
        total_s: 73.6, wait_s: 9.8, gen_s: 37.9, tool_s: 19.7, retry_s: 6.2,
        context_tokens: 289500, output_tokens: 23000, cache_hit_rate: 0.964, ttft_s: 1.8, model_s: 47.7, tps: 306, retry_count: 1,
        tools: [['edit_file', 3], ['run_command', 2]],
        substeps: [
          { sub_num: 1, step_idx: 38, created_ms: (now - 115) * 1000, action_summary: 'edit_file: ui/js/palette.js', wait_s: 1.8, gen_s: 18.4, tool_s: 5.5, retry_s: 6.2, total_s: 31.9, model_s: 20.2, ttft_s: 1.8, tps: 312, context_tokens: 289500, output_tokens: 6800, cache_hit_rate: 0.964, reply_text: 'Upgraded Cmd+K command palette with <mark> highlights and Tab group jump.' },
        ],
      },
    ],
    commands: {
      total: 4, succeeded: 4, failed: 0, total_duration_s: 6.4,
      programs: [['npm', 2], ['node', 2]],
      items: [
        { idx: 48, program: 'npm', summary: 'Run full check, test suite & benchmark', command: 'npm run check && npm test && npm run bench', exit_code: 0, duration_s: 1.8, created_ts: now - 15 },
        { idx: 36, program: 'node', summary: 'Rebuild single-file UI artifacts', command: 'node scripts/build-ui.mjs && node scripts/build-insights.mjs', exit_code: 0, duration_s: 0.9, created_ts: now - 90 },
      ],
    },
    files: {
      unique_files: 3,
      totals: { read: 5, edit: 4, write: 2, search: 1, added_lines: 186, removed_lines: 24 },
      items: [
        {
          path: '/workspace/agy-context/core/burn-rate.mjs',
          short_path: 'core/burn-rate.mjs',
          basename: 'burn-rate.mjs',
          read: 1, edit: 1, write: 1, search: 0, added_lines: 64, removed_lines: 0, last_idx: 28,
          events: [
            {
              idx: 28, op: 'edit', tool: 'edit_file', summary: 'Add rolling 5h velocity & budget cap projection', added_lines: 64, removed_lines: 0, duration_s: 0.4, created_ts: now - 210,
              diff_hunks: [{ context_before: ['export function computeBurnRate(sessions, opts) {'], old_lines: ['  return { total_tokens: 0 };'], new_lines: ['  const tokensPerMin = Math.round(totalTokens / (activeSpanHours * 60));', '  const usdPerHour = Math.round((totalCostUsd / activeSpanHours) * 100) / 100;', '  return { tokens_per_min: tokensPerMin, usd_per_hour: usdPerHour };'], context_after: ['}'] }],
            },
          ],
        },
        {
          path: '/workspace/agy-context/ui/js/palette.js',
          short_path: 'ui/js/palette.js',
          basename: 'palette.js',
          read: 2, edit: 2, write: 0, search: 0, added_lines: 92, removed_lines: 14, last_idx: 38,
          events: [{ idx: 38, op: 'edit', tool: 'edit_file', summary: 'Add <mark> fuzzy highlights & Tab group jump', added_lines: 92, removed_lines: 14, duration_s: 0.5, created_ts: now - 110, diff_hunks: [] }],
        },
        {
          path: '/workspace/agy-context/reader.mjs',
          short_path: 'reader.mjs',
          basename: 'reader.mjs',
          read: 2, edit: 1, write: 1, search: 1, added_lines: 30, removed_lines: 10, last_idx: 42,
          events: [{ idx: 42, op: 'read', tool: 'read_file', summary: 'Verify facade exports & __testables parity', added_lines: 0, removed_lines: 0, duration_s: 0.2, created_ts: now - 60, diff_hunks: [] }],
        },
      ],
    },
    fleet: {
      children: [{ conversation_id: 'demo-sub-verifier', title: 'v2.2.0 E2E Browser Verifier', model: 'gemini-3-flash', step_count: 18, active_context_tokens: 48200, is_running: false }],
      tasks: [
        { title: 'Modularize core/ & unminify dashboard.js', status: 'done', owner: 'coordinator' },
        { title: 'Verify 5,000-step benchmark (< 500ms)', status: 'done', owner: 'coordinator' },
        { title: 'Run 3-OS GitHub Actions CI', status: 'in_progress', owner: 'verifier' },
      ],
      events: [
        { idx: 44, kind: 'delegation', actor: 'verifier', tool: 'invoke_subagent', summary: 'Delegated visual E2E verification across Dark & Light themes', created_ts: now - 45 },
      ],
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
  const ver = String(pkg.version || '2.2.0');
  const uiHtml = assembleUiHtml().replace(/<script[^>]+src="\/preload\.js"[^>]*><\/script>\s*/i, '');
  const mockScript = buildDemoMockScript(ver);
  return uiHtml.replace('</head>', `${mockScript}\n</head>`);
}

const isCli = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isCli) {
  const checkOnly = process.argv.includes('--check');
  const built = assembleDemoHtml();
  if (checkOnly) {
    const existing = fs.existsSync(OUT_DEMO)
      ? fs.readFileSync(OUT_DEMO, 'utf8').replace(/\r\n/g, '\n')
      : '';
    if (existing !== built) {
      console.error('docs/demo/index.html is out of sync. Run: node scripts/build-demo.mjs');
      process.exit(1);
    }
    console.log(`docs/demo/index.html is up-to-date (${built.length} chars).`);
  } else {
    fs.mkdirSync(path.dirname(OUT_DEMO), { recursive: true });
    fs.writeFileSync(OUT_DEMO, built, 'utf8');
    console.log(`Built docs/demo/index.html successfully (${built.length} chars).`);
  }
}
