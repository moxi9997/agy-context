#!/usr/bin/env node
/**
 * AGY Context Zero-Dependency Cross-Platform CLI (Node.js 22.5+ / 24 LTS)
 * 100% local read-only SQLite telemetry, health doctor, search, A/B compare & offline HTML/MD export.
 *
 * Usage:
 *   agy-context status     [--session <id>] [--json]
 *   agy-context doctor     [--session <id>] [--json]
 *   agy-context watch      [--session <id>] [--interval 2]
 *   agy-context statusline [--session <id>] [--format plain|tmux|json]
 *   agy-context burn       [--hours 5] [--json]
 *   agy-context analytics  [--range today|7d|30d|all] [--json]
 *   agy-context search     <query> [--kind all|command|error|file|user] [--range 30d] [--limit 20] [--json]
 *   agy-context compare    <sessionA> <sessionB> [--json]
 *   agy-context export     [--session <id>] [--format md|html|json] [--out <file>] [--no-redact]
 *   agy-context config     [show|init|path] [--force] [--json]
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { compareSessions, getSessionNote, listNotedSessions, readActivity, readAdvisor, readAnalytics, readBurnRate, saveSessionNote, searchCrossSessions } from './reader.mjs';
import { getConfigPath, initUserConfigFile, loadUserConfig } from './core/config.mjs';
import { getLocalVersion } from './updater.mjs';

const USE_COLOR = Boolean(process.stdout.isTTY && !process.env.NO_COLOR);
const C = {
  reset: USE_COLOR ? '\x1b[0m' : '',
  bold: USE_COLOR ? '\x1b[1m' : '',
  dim: USE_COLOR ? '\x1b[2m' : '',
  cyan: USE_COLOR ? '\x1b[36m' : '',
  green: USE_COLOR ? '\x1b[32m' : '',
  yellow: USE_COLOR ? '\x1b[33m' : '',
  red: USE_COLOR ? '\x1b[31m' : '',
  purple: USE_COLOR ? '\x1b[35m' : '',
};

function fmtNum(n) {
  const v = Number(n || 0);
  if (Math.abs(v) >= 1_000_000) return `${(v / 1_000_000).toFixed(2)}M`;
  if (Math.abs(v) >= 1_000) return `${(v / 1_000).toFixed(1)}k`;
  return String(Math.round(v));
}

function fmtPct(r) {
  return `${(Number(r || 0) * 100).toFixed(1)}%`;
}

function fmtDur(sec) {
  const s = Math.max(0, Math.round(Number(sec || 0)));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ${s % 60}s`;
  return `${Math.floor(m / 60)}h ${m % 60}m`;
}

function bar(ratio, width = 20) {
  const r = Math.max(0, Math.min(1, Number(ratio || 0)));
  const fill = Math.round(r * width);
  return '█'.repeat(fill) + '░'.repeat(Math.max(0, width - fill));
}

function redactText(input) {
  let s = String(input ?? '');
  s = s.replace(/\/Users\/[^/\s"'`]+/g, '/Users/<user>');
  s = s.replace(/\/home\/[^/\s"'`]+/g, '/home/<user>');
  s = s.replace(/[A-Za-z]:\\Users\\[^\\\s"'`]+/g, 'C:\\Users\\<user>');
  s = s.replace(/[A-Za-z]:\/Users\/[^/\s"'`]+/g, 'C:/Users/<user>');
  s = s.replace(/\b(Bearer\s+)[A-Za-z0-9._~+/=-]{12,}/gi, '$1<redacted>');
  s = s.replace(/\b((?:api[_-]?key|access[_-]?token|auth[_-]?token|secret[_-]?key|password)\s*[=:]\s*["']?)[^\s"'&;,]{8,}/gi, '$1<redacted>');
  s = s.replace(/\b(sk-[A-Za-z0-9_-]{12,}|AIza[0-9A-Za-z_-]{20,}|gh[pousr]_[A-Za-z0-9_]{16,}|xox[baprs]-[A-Za-z0-9-]{12,}|AKIA[0-9A-Z]{16})\b/g, '<redacted-key>');
  s = s.replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, '<redacted-email>');
  return s;
}

function escHtml(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function parseCliArgs(argv) {
  const pos = [];
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const key = a.slice(2);
      const next = argv[i + 1];
      if (next && !next.startsWith('--')) {
        flags[key] = next;
        i++;
      } else {
        flags[key] = true;
      }
    } else if (a === '-h') {
      flags.help = true;
    } else if (a === '-v') {
      flags.version = true;
    } else {
      pos.push(a);
    }
  }
  return { cmd: pos[0] || 'status', args: pos.slice(1), flags };
}

function printHelp() {
  console.log(`${C.bold}${C.cyan}AGY Context CLI${C.reset} v${getLocalVersion()} ${C.dim}(100% Local Read-Only · Zero Dependencies)${C.reset}

Usage:
  agy-context status     [--session <id>] [--json]
  agy-context doctor     [--session <id>] [--json]
  agy-context roi        [--session <id>] [--json]
  agy-context fleet      [--session <id>] [--json]
  agy-context advise     [--range today|7d|30d|all] [--json]
  agy-context watch      [--session <id>] [--interval 2]
  agy-context statusline [--session <id>] [--format plain|tmux|json]
  agy-context burn       [--hours 5] [--json]
  agy-context analytics  [--range today|7d|30d|all] [--json]
  agy-context note       <sessionId> [--star|--unstar] [--tag a,b] [--text "..."] [--json]
  agy-context notes      [--starred] [--tag <tag>] [--json]
  agy-context search     <query> [--kind all|command|error|file|user] [--range 30d] [--limit 20] [--json]
  agy-context compare    <sessionA> <sessionB> [--json]
  agy-context export     [--session <id>] [--format md|html|json] [--out <file>] [--no-redact]
  agy-context config     [show|init|path] [--force] [--json]
  agy-context --version | --help
`);
}

function buildCliMarkdown(data, { redact = true } = {}) {
  const clean = (v) => (redact ? redactText(v) : String(v ?? ''));
  const s = data.session || {};
  const ctx = data.context || {};
  const st = data.stats || {};
  const h = data.health || null;
  const lines = [
    `# AGY Context Report`,
    '',
    `- **Session**: ${clean(s.title)} (\`${s.conversation_id}\`)`,
    `- **Model / Status**: \`${ctx.model || '—'}\` · ${s.is_running ? 'Running' : 'Idle'}`,
    `- **Window**: ${ctx.usage_pct || 0}% (${fmtNum(ctx.active_context_tokens)} / ${fmtNum(ctx.target_limit || 512000)})`,
    `- **Cache Hit**: ${fmtPct(ctx.avg_cache_hit_rate)} (Drops: ${ctx.cache_drop_count || 0})`,
    `- **Cost / Cache Savings**: $${Number(ctx.estimated_cost_usd || 0).toFixed(2)} (Saved $${Number(ctx.estimated_cache_savings_usd || 0).toFixed(2)} / ${ctx.cache_savings_pct || 0}%)`,
    `- **Retries / Speed**: ${st.failure_count || 0} retries · ${ctx.avg_tps || 0} tok/s`,
  ];
  if (h) {
    lines.push(`- **Health Score**: ${h.score}/100 (${h.grade} · ${h.label})`);
    if (h.findings?.length) {
      lines.push('', '## Health Findings', '');
      for (const f of h.findings) lines.push(`- **[${f.severity}]** ${clean(f.title)} — ${clean(f.detail)}`);
    }
    if (h.smart_compact_cmd) {
      lines.push('', '## Tailored /compact Command', '', '```', clean(h.smart_compact_cmd), '```');
    }
  }
  return lines.join('\n') + '\n';
}

function buildCliHtml(data, { redact = true } = {}) {
  const clean = (v) => escHtml(redact ? redactText(v) : String(v ?? ''));
  const s = data.session || {};
  const ctx = data.context || {};
  const st = data.stats || {};
  const h = data.health || null;
  const turns = ctx.turns || [];
  const maxTok = Math.max(10_000, ...turns.map((t) => Number(t.total || 0)));
  const W = 760, H = 160, padL = 48, padR = 14, padT = 12, padB = 22;
  const cw = W - padL - padR, ch = H - padT - padB;
  const pts = turns.map((t, i) => {
    const x = padL + (turns.length > 1 ? (i / (turns.length - 1)) * cw : cw / 2);
    const y = padT + ch - (Number(t.total || 0) / maxTok) * ch;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const svg = turns.length >= 2
    ? `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block"><polyline points="${pts.join(' ')}" fill="none" stroke="#38bdf8" stroke-width="2.2"/><text x="${padL - 6}" y="${padT + 4}" text-anchor="end" font-size="10" fill="currentColor" opacity="0.6">${fmtNum(maxTok)}</text><text x="${padL - 6}" y="${padT + ch}" text-anchor="end" font-size="10" fill="currentColor" opacity="0.6">0</text></svg>`
    : '<p style="opacity:.6">No multi-turn context history.</p>';

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head><meta charset="UTF-8"/><meta name="viewport" content="width=device-width,initial-scale=1.0"/>
<title>AGY Context · ${clean(s.title)}</title>
<style>
  :root{--bg:#0b101b;--card:#131b2b;--fg:#e2e8f0;--muted:#94a3b8;--line:rgba(148,163,184,.16);--cyan:#38bdf8;--green:#4ade80;--red:#f87171}
  :root[data-theme="light"]{--bg:#f2f4f7;--card:#ffffff;--fg:#1f2937;--muted:#526071;--line:rgba(15,23,42,.09);--cyan:#0369a1;--green:#166534;--red:#b91c1c}
  body{margin:0;padding:24px 16px;background:var(--bg);color:var(--fg);font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC",sans-serif;line-height:1.5}
  .wrap{max-width:920px;margin:0 auto;display:flex;flex-direction:column;gap:14px}
  .card{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:16px 18px}
  .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px}
  .mono{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace}
  .btn{background:transparent;color:var(--fg);border:1px solid var(--line);border-radius:7px;padding:5px 10px;cursor:pointer}
</style>
</head>
<body><div class="wrap">
  <div class="card" style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap">
    <div>
      <div style="font-size:11px;color:var(--cyan);font-weight:700">AGY CONTEXT CLI · INTERACTIVE REPORT</div>
      <h1 style="margin:4px 0;font-size:18px">${clean(s.title)}</h1>
      <div class="mono" style="font-size:11px;color:var(--muted)">${clean(s.conversation_id)} · ${clean(ctx.model || '—')}${redact ? ' · Redacted' : ''}</div>
    </div>
    <button class="btn" onclick="document.documentElement.dataset.theme=document.documentElement.dataset.theme==='light'?'dark':'light'">◐ Theme</button>
  </div>
  <div class="grid">
    <div class="card"><div style="font-size:11px;color:var(--muted)">Context Window</div><div class="mono" style="font-size:18px;font-weight:700;color:var(--cyan)">${ctx.usage_pct || 0}%</div></div>
    <div class="card"><div style="font-size:11px;color:var(--muted)">Cache Hit</div><div class="mono" style="font-size:18px;font-weight:700;color:var(--green)">${fmtPct(ctx.avg_cache_hit_rate)}</div></div>
    <div class="card"><div style="font-size:11px;color:var(--muted)">Est. Cost / Saved</div><div class="mono" style="font-size:18px;font-weight:700">$${Number(ctx.estimated_cost_usd || 0).toFixed(2)}</div><div class="mono" style="font-size:11px;color:var(--green)">Saved $${Number(ctx.estimated_cache_savings_usd || 0).toFixed(2)} (${ctx.cache_savings_pct || 0}%)</div></div>
    <div class="card"><div style="font-size:11px;color:var(--muted)">Health Score</div><div class="mono" style="font-size:18px;font-weight:700">${h ? `${h.score}/100 (${h.grade})` : '—'}</div><div style="font-size:11px;color:var(--muted)">Retries: ${st.failure_count || 0}</div></div>
  </div>
  <div class="card"><div style="font-weight:700;margin-bottom:8px">Context Growth</div>${svg}</div>
  ${h && h.findings?.length ? `<div class="card"><div style="font-weight:700;margin-bottom:8px">Optimization Playbook</div>${h.findings.map((f) => `<div style="padding:6px 0;border-bottom:1px solid var(--line)"><strong>${clean(f.title)}</strong><div style="font-size:12px;color:var(--muted)">${clean(f.detail)}</div></div>`).join('')}</div>` : ''}
</div></body></html>
`;
}

export function runCli(argv = process.argv.slice(2)) {
  const { cmd, args, flags } = parseCliArgs(argv);
  if (flags.help || cmd === 'help') {
    printHelp();
    return 0;
  }
  if (flags.version || cmd === 'version') {
    console.log(getLocalVersion());
    return 0;
  }

  if (cmd === 'status') {
    const data = readActivity({ selectedSession: String(flags.session || ''), limit: 80, viewMode: 'window', ctxLimit: 512_000 });
    if (flags.json) {
      console.log(JSON.stringify(data, null, 2));
      return 0;
    }
    if (!data.active || !data.session) {
      console.log(`${C.yellow}No active or recent Antigravity session found.${C.reset}`);
      return 0;
    }
    const s = data.session, ctx = data.context || {}, st = data.stats || {}, h = data.health || null;
    const pctColor = (ctx.usage_pct || 0) >= 80 ? C.red : ((ctx.usage_pct || 0) >= 60 ? C.yellow : C.cyan);
    console.log(`${C.bold}${C.cyan}AGY Context${C.reset} · ${s.is_running ? `${C.green}● RUNNING${C.reset}` : `${C.dim}○ IDLE${C.reset}`} · ${C.bold}${s.title}${C.reset}`);
    console.log(`${C.dim}Session:${C.reset} ${s.conversation_id}  ${C.dim}Model:${C.reset} ${ctx.model || '—'}  ${C.dim}Step:${C.reset} #${st.latest_step}`);
    console.log(`${C.dim}Window :${C.reset} ${pctColor}${bar((ctx.usage_pct || 0) / 100)} ${ctx.usage_pct || 0}%${C.reset} (${fmtNum(ctx.active_context_tokens)} / ${fmtNum(ctx.target_limit || 512_000)})`);
    console.log(`${C.dim}Cache  :${C.reset} ${C.green}${fmtPct(ctx.avg_cache_hit_rate)}${C.reset} avg / ${fmtPct(ctx.latest_cache_hit_rate)} latest  ${C.dim}Drops:${C.reset} ${ctx.cache_drop_count || 0}`);
    console.log(`${C.dim}Cost   :${C.reset} $${Number(ctx.estimated_cost_usd || 0).toFixed(2)}  ${C.green}Saved $${Number(ctx.estimated_cache_savings_usd || 0).toFixed(2)} (${ctx.cache_savings_pct || 0}%)${C.reset}  ${C.dim}TPS:${C.reset} ${ctx.avg_tps || 0} t/s  ${C.dim}Retries:${C.reset} ${st.failure_count || 0}`);
    if (h) {
      const hc = h.score >= 80 ? C.green : (h.score >= 60 ? C.yellow : C.red);
      console.log(`${C.dim}Health :${C.reset} ${hc}${C.bold}${h.score}/100 (${h.grade} · ${h.label})${C.reset}  ${C.dim}Findings:${C.reset} ${(h.findings || []).length}`);
    }
    return 0;
  }

  if (cmd === 'doctor') {
    const data = readActivity({ selectedSession: String(flags.session || ''), limit: 120, viewMode: 'window', ctxLimit: 512_000 });
    if (flags.json) {
      console.log(JSON.stringify({ ok: data.ok, session: data.session, health: data.health }, null, 2));
      return 0;
    }
    if (!data.active || !data.health) {
      console.log(`${C.yellow}No session available to diagnose.${C.reset}`);
      return 0;
    }
    const h = data.health;
    const hc = h.score >= 80 ? C.green : (h.score >= 60 ? C.yellow : C.red);
    console.log(`${C.bold}AGY Context Health Doctor${C.reset} · ${data.session.title}`);
    console.log(`Score: ${hc}${C.bold}${h.score}/100 (${h.grade} · ${h.label})${C.reset}\n`);
    for (const d of h.dimensions || []) {
      console.log(`  ${d.label.padEnd(6, '　')} ${C.cyan}${bar(d.max > 0 ? d.score / d.max : 1, 16)}${C.reset} ${d.score}/${d.max}`);
    }
    console.log('');
    if ((h.findings || []).length) {
      console.log(`${C.bold}Findings:${C.reset}`);
      for (const f of h.findings) {
        const sc = f.severity === 'high' ? C.red : (f.severity === 'medium' ? C.yellow : C.cyan);
        console.log(`  ${sc}[${f.severity.toUpperCase()}]${C.reset} ${f.title}`);
        console.log(`         ${C.dim}${f.detail}${C.reset}`);
      }
    } else {
      console.log(`${C.green}✓ No major context waste or anomalies detected.${C.reset}`);
    }
    if (h.smart_compact_cmd) {
      console.log(`\n${C.bold}Tailored /compact:${C.reset}\n  ${C.cyan}${h.smart_compact_cmd}${C.reset}`);
    }
    return 0;
  }

  if (cmd === 'roi') {
    const data = readActivity({ selectedSession: String(flags.session || ''), limit: 120, viewMode: 'window', ctxLimit: 512_000 });
    const roi = data.context?.roi || null;
    if (flags.json) {
      console.log(JSON.stringify({ ok: data.ok, session: data.session?.conversation_id || null, roi }, null, 2));
      return 0;
    }
    if (!data.active || !roi) {
      console.log(`${C.yellow}No session available for Skill/MCP Context ROI audit.${C.reset}`);
      return 0;
    }
    const s = roi.summary;
    console.log(`${C.bold}${C.cyan}Antigravity Skill / MCP Context ROI Audit${C.reset} · ${data.session.title}`);
    console.log(`Grade: ${C.bold}${s.efficiency_grade}${C.reset}  Baseline: ${fmtNum(s.baseline_tokens)} (${s.baseline_pct}%)  MCP Schemas: ${fmtNum(s.mcp_schema_tokens)} (${s.idle_mcp_count}/${s.total_mcp_count} idle)  Idle Overhead: ≈${fmtNum(s.idle_overhead_tokens)}`);
    if ((roi.black_holes || []).length) {
      console.log(`\n${C.bold}Context Black Holes:${C.reset}`);
      for (const bh of roi.black_holes) {
        const sc = bh.severity === 'high' ? C.red : bh.severity === 'medium' ? C.yellow : C.cyan;
        console.log(`  ${sc}[${bh.severity.toUpperCase()}]${C.reset} ${bh.title}`);
        console.log(`         ${C.dim}${bh.suggestion}${C.reset}`);
      }
    } else {
      console.log(`${C.green}✓ No significant context black holes detected.${C.reset}`);
    }
    return 0;
  }

  if (cmd === 'fleet') {
    const data = readActivity({ selectedSession: String(flags.session || ''), limit: 60, viewMode: 'window', ctxLimit: 512_000 });
    const ledger = data.fleet?.ledger || null;
    if (flags.json) {
      console.log(JSON.stringify({ ok: data.ok, session: data.session?.conversation_id || null, ledger }, null, 2));
      return 0;
    }
    if (!data.active || !ledger || !ledger.totals) {
      console.log(`${C.yellow}No active fleet ledger available.${C.reset}`);
      return 0;
    }
    const t = ledger.totals;
    console.log(`${C.bold}${C.cyan}Antigravity Fleet Total-Cost Ledger${C.reset} · ${t.agent_count} agents (${t.running_count} running)`);
    console.log(`Spend: ${C.bold}$${t.total_cost_usd.toFixed(2)}${C.reset} (Cache Saved: ${C.green}$${t.total_cache_savings_usd.toFixed(2)}${C.reset})  Tokens: ${fmtNum(t.total_tokens)}  Steps: #${t.total_steps}`);
    console.log(`Critical Path: ${fmtDur(t.critical_path_sec)}  Parallel Saved: ${C.cyan}${fmtDur(t.parallel_saved_sec)}${C.reset} (${t.parallel_speedup}x)\n`);
    const printTree = (node, indent = '') => {
      if (!node) return;
      const crit = node.on_critical_path && t.agent_count > 1 ? ` ${C.yellow}[CRITICAL]${C.reset}` : '';
      console.log(`${indent}${node.is_current ? C.cyan + '●' + C.reset : '├'} ${node.title} ${C.dim}($${node.estimated_cost_usd.toFixed(2)} · ${node.share_cost_pct}% · ${fmtNum(node.cumulative_tokens)} tok · ${fmtDur(node.duration_sec)})${C.reset}${crit}`);
      for (const ch of node.children || []) printTree(ch, indent + '  ');
    };
    printTree(ledger.tree);
    return 0;
  }

  if (cmd === 'advise') {
    const range = ['today', '7d', '30d', 'all'].includes(flags.range || args[0]) ? (flags.range || args[0]) : '7d';
    const res = readAdvisor(range);
    if (flags.json) {
      console.log(JSON.stringify(res, null, 2));
      return 0;
    }
    const a = res.advisor || {};
    console.log(`${C.bold}${C.cyan}Antigravity Savings & Workflow Advisor${C.reset} (${range}) · Grade ${C.bold}${a.grade || '-'}${C.reset}`);
    console.log(`Estimated Avoidable Spend: ${C.yellow}$${Number(a.avoidable_cost_usd || 0).toFixed(2)}${C.reset}  Cache Drops: ${a.cache_drop_count || 0}\n`);
    for (const r of a.recommendations || []) {
      const sc = r.severity === 'high' ? C.red : r.severity === 'medium' ? C.yellow : C.cyan;
      console.log(`  ${sc}[${r.severity.toUpperCase()}]${C.reset} ${r.title}`);
      console.log(`         ${C.dim}${r.action}${C.reset}`);
    }
    if (a.rule_snippet) {
      console.log(`\n${C.bold}Suggested AGENTS.md Snippet:${C.reset}\n${C.dim}${a.rule_snippet}${C.reset}`);
    }
    return 0;
  }

  if (cmd === 'analytics') {
    const range = ['today', '7d', '30d', 'all'].includes(flags.range || args[0]) ? (flags.range || args[0]) : '7d';
    const data = readAnalytics(range);
    if (flags.json) {
      console.log(JSON.stringify(data, null, 2));
      return 0;
    }
    const k = data.kpi || {};
    console.log(`${C.bold}${C.cyan}AGY Context Analytics${C.reset} (${range})`);
    console.log(`Sessions: ${k.session_count} (${k.running_count} running)  Turns: ${k.total_turns}  Active: ${fmtDur(k.total_active_sec)}`);
    console.log(`Tokens  : ${fmtNum(k.total_tokens)}  Cache Hit: ${C.green}${fmtPct(k.avg_cache_hit_rate)}${C.reset}  Retries: ${k.total_failures}`);
    console.log(`Cost    : $${Number(k.estimated_cost_usd || 0).toFixed(2)}  ${C.green}Cache Saved: $${Number(k.estimated_cache_savings_usd || 0).toFixed(2)} (${k.cache_savings_pct || 0}%)${C.reset}`);
    return 0;
  }

  if (cmd === 'search') {
    const query = args.join(' ').trim();
    const res = searchCrossSessions({
      query,
      kind: String(flags.kind || 'all'),
      range: String(flags.range || '30d'),
      limit: Number(flags.limit || 20),
    });
    if (flags.json) {
      console.log(JSON.stringify(res, null, 2));
      return 0;
    }
    console.log(`${C.bold}Search "${query}"${C.reset} · scanned ${res.scanned_sessions} sessions · ${res.total_matches} matches\n`);
    for (const it of res.items || []) {
      console.log(`  ${C.cyan}[${it.kind}]${C.reset} #${it.idx} ${C.bold}${it.session_title}${C.reset} ${C.dim}(${it.workspace})${C.reset}`);
      console.log(`    ${it.summary}`);
    }
    return 0;
  }

  if (cmd === 'compare') {
    const res = compareSessions(args[0] || '', args[1] || '');
    if (flags.json) {
      console.log(JSON.stringify(res, null, 2));
      return res.ok ? 0 : 1;
    }
    if (!res.ok) {
      console.error(`${C.red}${res.warning || 'Comparison failed'}${C.reset}`);
      return 1;
    }
    console.log(`${C.bold}Session A/B Compare${C.reset}`);
    console.log(`  ${C.cyan}A:${C.reset} ${res.a.title} (${res.a.model || '—'})`);
    console.log(`  ${C.purple}B:${C.reset} ${res.b.title} (${res.b.model || '—'})\n`);
    for (const m of res.metrics || []) {
      const win = m.better === 'a' ? `${C.green}← A${C.reset}` : (m.better === 'b' ? `${C.green}B →${C.reset}` : `${C.dim}=${C.reset}`);
      console.log(`  ${m.key.padEnd(28)} A=${String(m.val_a).padEnd(10)} B=${String(m.val_b).padEnd(10)} ${win}`);
    }
    return 0;
  }

  if (cmd === 'statusline') {
    const data = readActivity({ selectedSession: String(flags.session || ''), limit: 30, viewMode: 'window', ctxLimit: 512_000 });
    const ctx = data.context || {};
    const h = data.health || {};
    const fmt = String(flags.format || 'plain').toLowerCase();
    const payload = {
      active: Boolean(data.active),
      running: Boolean(data.session?.is_running),
      usage_pct: Number(ctx.usage_pct || 0),
      cache_hit_pct: Math.round(Number(ctx.avg_cache_hit_rate || 0) * 1000) / 10,
      cost_usd: Number(ctx.estimated_cost_usd || 0),
      health_score: Number(h.score || 0),
      health_grade: h.grade || '-',
    };
    if (flags.json || fmt === 'json') {
      console.log(JSON.stringify(payload));
      return 0;
    }
    if (!data.active) {
      console.log('AGY idle');
      return 0;
    }
    const dot = payload.running ? '●' : '○';
    if (fmt === 'tmux') {
      const col = payload.usage_pct >= 80 ? '#[fg=red]' : payload.usage_pct >= 60 ? '#[fg=yellow]' : '#[fg=cyan]';
      console.log(`${col}${dot} AGY ${payload.usage_pct}%#[default] · ${payload.cache_hit_pct}%hit · $${payload.cost_usd.toFixed(2)} · ${payload.health_grade}${payload.health_score}`);
      return 0;
    }
    console.log(`${dot} AGY ${payload.usage_pct}% · ${payload.cache_hit_pct}%hit · $${payload.cost_usd.toFixed(2)} · ${payload.health_grade}${payload.health_score}`);
    return 0;
  }

  if (cmd === 'burn') {
    const hrs = Number(flags.hours || args[0] || 0) || null;
    const res = readBurnRate({ windowHours: hrs });
    if (flags.json) {
      console.log(JSON.stringify(res, null, 2));
      return 0;
    }
    const b = res.burn_rate;
    const lvColor = b.level === 'danger' ? C.red : b.level === 'warn' ? C.yellow : C.green;
    console.log(`${C.bold}${C.cyan}Rolling ${b.window_hours}h Burn-Rate Monitor${C.reset}  ${C.dim}(${b.sessions_count} sessions, ${b.running_count} running)${C.reset}`);
    console.log(`  Tokens   : ${C.bold}${fmtNum(b.total_tokens)}${C.reset}  ${C.dim}(${fmtNum(b.tokens_per_min)} tok/min · ${b.total_turns} turns)${C.reset}`);
    console.log(`  Spend    : ${lvColor}$${b.estimated_cost_usd.toFixed(2)}${C.reset}  ${C.dim}($${b.usd_per_hour.toFixed(2)}/hr · 8h proj ~$${b.projected_workday_usd.toFixed(2)})${C.reset}`);
    console.log(`  Savings  : ${C.green}$${b.estimated_cache_savings_usd.toFixed(2)}${C.reset} saved by prompt cache`);
    console.log(`  Budget   : ${lvColor}${b.window_budget_pct}%${C.reset} of $${b.daily_budget_usd.toFixed(2)} daily cap${b.hours_to_budget_cap !== null ? ` (~${b.hours_to_budget_cap}h to cap)` : ''}`);
    return 0;
  }

  if (cmd === 'watch') {
    const sec = Math.max(1, Math.min(30, Number(flags.interval || 2) || 2));
    const renderTick = () => {
      const data = readActivity({ selectedSession: String(flags.session || ''), limit: 40, viewMode: 'window', ctxLimit: 512_000 });
      const burn = readBurnRate().burn_rate;
      const s = data.session || {};
      const ctx = data.context || {};
      const h = data.health || {};
      const st = data.stats || {};
      if (process.stdout.isTTY) process.stdout.write('\x1b[2J\x1b[H');
      console.log(`${C.bold}${C.cyan}AGY Context Live Watch${C.reset} ${C.dim}(every ${sec}s · Ctrl+C to exit)${C.reset}`);
      if (!data.active) {
        console.log(`\n${C.yellow}No active Antigravity session detected.${C.reset}`);
        return;
      }
      const badge = s.is_running ? `${C.green}● RUNNING${C.reset}` : `${C.dim}○ IDLE${C.reset}`;
      console.log(`\n${C.bold}${s.title}${C.reset}  ${badge}  ${C.dim}#${st.latest_step}${C.reset}`);
      console.log(`  Window : ${bar((ctx.usage_pct || 0) / 100, 24)} ${C.bold}${ctx.usage_pct || 0}%${C.reset} (${fmtNum(ctx.active_context_tokens)} / ${fmtNum(ctx.target_limit)})`);
      console.log(`  Cache  : ${C.green}${fmtPct(ctx.avg_cache_hit_rate)}${C.reset} · Speed ${ctx.avg_tps || 0} t/s · Cost $${Number(ctx.estimated_cost_usd || 0).toFixed(2)} (saved $${Number(ctx.estimated_cache_savings_usd || 0).toFixed(2)})`);
      console.log(`  Health : ${C.bold}${h.score ?? '—'}/100 (${h.grade || '—'})${C.reset} · Retries ${st.failure_count || 0}`);
      console.log(`  ${burn.window_hours}h Burn: $${burn.estimated_cost_usd.toFixed(2)} (${burn.usd_per_hour.toFixed(2)}/hr · ${fmtNum(burn.tokens_per_min)} tok/min)`);
    };
    renderTick();
    const timer = setInterval(renderTick, sec * 1000);
    process.on('SIGINT', () => { clearInterval(timer); process.exit(0); });
    return 0;
  }

  if (cmd === 'config') {
    const sub = String(args[0] || 'show').toLowerCase();
    const cfgPath = getConfigPath();
    if (sub === 'path') {
      console.log(cfgPath);
      return 0;
    }
    if (sub === 'init') {
      const r = initUserConfigFile({ configPath: cfgPath, force: Boolean(flags.force) });
      if (flags.json) {
        console.log(JSON.stringify(r, null, 2));
        return 0;
      }
      console.log(r.created ? `${C.green}Created config template -> ${r.path}${C.reset}` : `${C.yellow}Config already exists -> ${r.path} (pass --force to overwrite)${C.reset}`);
      return 0;
    }
    const cfg = loadUserConfig({ configPath: cfgPath, bypassCache: true });
    if (flags.json) {
      console.log(JSON.stringify({ path: cfgPath, exists: fs.existsSync(cfgPath), config: cfg }, null, 2));
      return 0;
    }
    console.log(`${C.bold}AGY Context Config${C.reset} ${C.dim}(${cfgPath}${fs.existsSync(cfgPath) ? '' : ' · using defaults'})${C.reset}`);
    console.log(JSON.stringify(cfg, null, 2));
    return 0;
  }

  if (cmd === 'note') {
    const cid = String(args[0] || flags.session || '').trim();
    if (!cid) {
      console.error(`${C.red}Usage: agy-context note <sessionId> [--star|--unstar] [--tag a,b] [--text "..."]${C.reset}`);
      return 1;
    }
    const patch = {};
    if (flags.star) patch.starred = true;
    if (flags.unstar) patch.starred = false;
    if (typeof flags.tag === 'string') patch.tags = flags.tag;
    if (typeof flags.text === 'string') patch.note = flags.text;
    const res = Object.keys(patch).length ? saveSessionNote(cid, patch) : { ok: true, conversation_id: cid, entry: getSessionNote(cid) };
    if (flags.json) {
      console.log(JSON.stringify(res, null, 2));
      return 0;
    }
    const e = res.entry;
    console.log(`${C.bold}${e.starred ? '★' : '☆'} ${cid}${C.reset}  ${e.tags?.length ? C.cyan + e.tags.map((t) => `#${t}`).join(' ') + C.reset : ''}`);
    if (e.note) console.log(`  ${e.note}`);
    return 0;
  }

  if (cmd === 'notes') {
    const items = listNotedSessions({
      starredOnly: Boolean(flags.starred),
      tag: typeof flags.tag === 'string' ? flags.tag : '',
    });
    if (flags.json) {
      console.log(JSON.stringify({ ok: true, total: items.length, items }, null, 2));
      return 0;
    }
    console.log(`${C.bold}${C.cyan}Saved Session Notes & Stars${C.reset} (${items.length})`);
    for (const it of items) {
      const tags = (it.tags || []).map((t) => `#${t}`).join(' ');
      console.log(`  ${it.starred ? C.yellow + '★' + C.reset : '·'} ${C.bold}${it.conversation_id}${C.reset} ${C.cyan}${tags}${C.reset}`);
      if (it.note) console.log(`    ${C.dim}${it.note}${C.reset}`);
    }
    return 0;
  }

  if (cmd === 'export') {
    const data = readActivity({ selectedSession: String(flags.session || ''), limit: 120, viewMode: 'window', ctxLimit: 512_000 });
    const fmt = String(flags.format || 'md').toLowerCase();
    const redact = !flags['no-redact'];
    let output = '';
    if (fmt === 'json') {
      const raw = JSON.stringify(data, null, 2);
      output = redact ? redactText(raw) : raw;
    } else if (fmt === 'html') {
      output = buildCliHtml(data, { redact });
    } else {
      output = buildCliMarkdown(data, { redact });
    }
    if (flags.out && typeof flags.out === 'string') {
      const outPath = path.resolve(flags.out);
      fs.mkdirSync(path.dirname(outPath), { recursive: true });
      fs.writeFileSync(outPath, output, 'utf8');
      console.log(`${C.green}Exported ${fmt.toUpperCase()} report -> ${outPath} (${output.length} chars)${C.reset}`);
    } else {
      process.stdout.write(output);
    }
    return 0;
  }

  console.error(`${C.red}Unknown command: ${cmd}${C.reset}`);
  printHelp();
  return 1;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isMain) {
  process.exitCode = runCli(process.argv.slice(2));
}
