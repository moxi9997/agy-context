/**
 * AGY Context — Antigravity Skill / Rule / MCP Context ROI & "Black-Hole" Auditor.
 * 100% pure Node.js, strictly read-only. Never writes or modifies any host file.
 *
 * Measures:
 *   1. Configured Antigravity MCP servers & tool schema token footprint vs actual session calls.
 *   2. Loaded Antigravity Skills (`SKILL.md`) & Rules token footprint vs session activity.
 *   3. Per-tool context drain (total output tokens / calls) & repeated file-read waste.
 *   4. Prioritized "Black-Hole" findings with actionable optimization tips.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { getModelPricing } from './pricing.mjs';

let inventoryCache = { sig: '', ts: 0, data: null };
const INVENTORY_TTL_MS = 30_000;

function safeStat(p) {
  try {
    return fs.statSync(p);
  } catch {
    return null;
  }
}

function readDirSafe(dir) {
  try {
    return fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return [];
  }
}

function estimateTokensFromBytes(bytes) {
  return Math.max(0, Math.round(Number(bytes || 0) / 3.8));
}

/**
 * Strictly read-only scan of local Antigravity MCP tool schemas and installed rules/skills.
 * Cached for 30s to keep polling at 0ms overhead.
 */
export function scanAntigravityInventory({ appDataDir = null, configDir = null, bypassCache = false } = {}) {
  const home = os.homedir();
  const agyData = appDataDir || path.join(home, '.gemini', 'antigravity');
  const agyCfg = configDir || path.join(home, '.gemini', 'config');
  const sig = `${agyData}|${agyCfg}`;

  if (!bypassCache && inventoryCache.data && inventoryCache.sig === sig && Date.now() - inventoryCache.ts < INVENTORY_TTL_MS) {
    return inventoryCache.data;
  }

  // 1. Scan `<appDataDir>/mcp/<server>/*.json` tool schema sizes
  const mcpServers = [];
  const mcpRoot = path.join(agyData, 'mcp');
  for (const ent of readDirSafe(mcpRoot)) {
    if (!ent.isDirectory() || ent.name.startsWith('.')) continue;
    const srvDir = path.join(mcpRoot, ent.name);
    let toolCount = 0;
    let schemaBytes = 0;
    const toolNames = [];
    for (const f of readDirSafe(srvDir)) {
      if (!f.isFile()) continue;
      const fp = path.join(srvDir, f.name);
      const st = safeStat(fp);
      if (!st) continue;
      if (f.name.endsWith('.json')) {
        toolCount++;
        schemaBytes += st.size;
        toolNames.push(f.name.slice(0, -5));
      } else if (f.name.toLowerCase() === 'instructions.md') {
        schemaBytes += st.size;
      }
    }
    if (toolCount > 0 || schemaBytes > 0) {
      mcpServers.push({
        name: ent.name,
        tool_count: toolCount,
        schema_tokens: estimateTokensFromBytes(schemaBytes),
        tools: toolNames,
      });
    }
  }
  mcpServers.sort((a, b) => b.schema_tokens - a.schema_tokens);

  // 2. Scan installed plugin rules (`~/.gemini/config/plugins/*/rules/*.md`)
  const rules = [];
  const pluginsRoot = path.join(agyCfg, 'plugins');
  for (const pEnt of readDirSafe(pluginsRoot)) {
    if (!pEnt.isDirectory() || pEnt.name.startsWith('.')) continue;
    const rulesDir = path.join(pluginsRoot, pEnt.name, 'rules');
    for (const rEnt of readDirSafe(rulesDir)) {
      if (!rEnt.isFile() || !rEnt.name.endsWith('.md')) continue;
      const st = safeStat(path.join(rulesDir, rEnt.name));
      if (st && st.size > 0) {
        rules.push({
          plugin: pEnt.name,
          name: `${pEnt.name}/${rEnt.name}`,
          tokens: estimateTokensFromBytes(st.size),
        });
      }
    }
  }
  rules.sort((a, b) => b.tokens - a.tokens);

  const data = {
    mcp_servers: mcpServers,
    rules,
    total_mcp_schema_tokens: mcpServers.reduce((a, s) => a + s.schema_tokens, 0),
    total_rule_tokens: rules.reduce((a, r) => a + r.tokens, 0),
  };
  inventoryCache = { sig, ts: Date.now(), data };
  return data;
}

/**
 * Compute Antigravity-specific Context ROI & Black-Hole audit for a single session.
 */
export function computeContextRoi(sessionData, { inventory = null, customPricing = null } = {}) {
  const ctx = sessionData?.context || {};
  const files = sessionData?.files?.items || [];
  const steps = sessionData?.steps || [];
  const bCats = ctx.browser_categories || ctx.context_browser || [];
  const activeCtx = Math.max(1, Number(ctx.active_context_tokens || 0));
  const model = ctx.model || '';
  const [inRate] = getModelPricing(model, customPricing);

  const inv = inventory || scanAntigravityInventory();

  // Map actual tool usage from ctx.tool_counts + steps
  const toolCalls = new Map();
  for (const [name, cnt] of ctx.tool_counts || []) {
    toolCalls.set(String(name), (toolCalls.get(String(name)) || 0) + Number(cnt || 0));
  }
  const mcpServerCalls = new Map();
  for (const st of steps) {
    const tn = String(st.tool_name || '');
    if (!tn) continue;
    if (!toolCalls.has(tn)) toolCalls.set(tn, 0);
    if (tn === 'call_mcp_tool') {
      const hay = `${st.summary || ''} ${st.command || ''} ${st.detail || ''}`.toLowerCase();
      for (const srv of inv.mcp_servers || []) {
        const shortName = srv.name.split('_')[0].toLowerCase();
        if (hay.includes(srv.name.toLowerCase()) || (shortName.length >= 3 && hay.includes(shortName))) {
          mcpServerCalls.set(srv.name, (mcpServerCalls.get(srv.name) || 0) + 1);
        }
      }
    }
  }

  // 1. Audit MCP servers (schema footprint vs session calls)
  const mcpAudit = (inv.mcp_servers || []).map((srv) => {
    let calls = mcpServerCalls.get(srv.name) || 0;
    for (const tName of srv.tools || []) {
      calls += toolCalls.get(tName) || 0;
    }
    const status = calls > 0 ? 'used' : srv.schema_tokens >= 1500 ? 'idle_overhead' : 'idle';
    return {
      name: srv.name,
      tool_count: srv.tool_count,
      schema_tokens: srv.schema_tokens,
      calls,
      status,
    };
  });

  // 2. Audit Skills loaded in this session
  const skillCat = bCats.find((c) => c.key === 'skill');
  const skillTokMap = new Map();
  for (const it of skillCat?.items || []) {
    const label = String(it.title || it.meta || 'skill').replace(/^Skill:\s*/i, '').trim();
    skillTokMap.set(label, (skillTokMap.get(label) || 0) + Number(it.tokens || 0));
  }
  const skillsAudit = [];
  const seenSkills = new Set();
  for (const [name, cnt] of ctx.skills_loaded || []) {
    seenSkills.add(name);
    const estTok = skillTokMap.get(name) || Math.round((skillCat?.approx_tokens || 0) / Math.max(1, (ctx.skills_loaded || []).length));
    skillsAudit.push({
      name,
      loads: Number(cnt || 1),
      tokens: estTok,
      status: Number(cnt || 1) >= 2 ? 'reloaded' : estTok >= 8000 ? 'heavy' : 'active',
    });
  }
  for (const [name, tok] of skillTokMap.entries()) {
    if (!seenSkills.has(name) && tok > 0) {
      skillsAudit.push({ name, loads: 1, tokens: tok, status: tok >= 8000 ? 'heavy' : 'active' });
    }
  }
  skillsAudit.sort((a, b) => b.tokens - a.tokens);

  // 3. Audit per-tool context drain (`tool_def` + `tool_result` buckets)
  const toolDefCat = bCats.find((c) => c.key === 'tool_def');
  const toolResCat = bCats.find((c) => c.key === 'tool_result');
  const toolTokenMap = new Map();
  for (const it of toolDefCat?.items || []) {
    const name = String(it.title || '').trim();
    if (!name) continue;
    const rec = toolTokenMap.get(name) || { name, calls: 0, def_tokens: 0, result_tokens: 0 };
    rec.calls = Math.max(rec.calls, Number(it.count || 1));
    rec.def_tokens += Number(it.tokens || 0);
    toolTokenMap.set(name, rec);
  }
  for (const it of toolResCat?.items || []) {
    const raw = String(it.title || it.meta || '');
    const m = raw.match(/^([a-zA-Z0-9_.-]+)(?:\s*[:(·]|$)/);
    const name = m ? m[1] : 'tool_result';
    const rec = toolTokenMap.get(name) || { name, calls: 0, def_tokens: 0, result_tokens: 0 };
    rec.calls = Math.max(rec.calls, 1);
    rec.result_tokens += Number(it.tokens || 0);
    toolTokenMap.set(name, rec);
  }
  for (const [name, cnt] of toolCalls.entries()) {
    const rec = toolTokenMap.get(name) || { name, calls: 0, def_tokens: 0, result_tokens: 0 };
    rec.calls = Math.max(rec.calls, cnt);
    toolTokenMap.set(name, rec);
  }

  const toolRoi = Array.from(toolTokenMap.values())
    .map((r) => {
      const totalTokens = r.def_tokens + r.result_tokens;
      const avgPerCall = r.calls > 0 ? Math.round(totalTokens / r.calls) : totalTokens;
      const sharePct = Math.round((totalTokens / activeCtx) * 1000) / 10;
      const status = avgPerCall >= 12000 || sharePct >= 28 ? 'heavy_drain' : avgPerCall >= 4000 ? 'moderate' : 'efficient';
      return {
        name: r.name,
        calls: r.calls,
        total_tokens: totalTokens,
        avg_tokens_per_call: avgPerCall,
        share_pct: sharePct,
        status,
      };
    })
    .filter((r) => r.calls > 0 || r.total_tokens > 0)
    .sort((a, b) => b.total_tokens - a.total_tokens || b.calls - a.calls)
    .slice(0, 10);

  // 4. Repeated file reads waste detection
  const repeatedFiles = files
    .filter((f) => Number(f.read || 0) >= 3)
    .map((f) => ({
      path: f.short_path || f.path,
      basename: f.basename || f.short_path || f.path,
      reads: Number(f.read || 0),
      est_wasted_tokens: Math.max(0, (Number(f.read || 0) - 1) * 2800),
      last_idx: f.last_idx || 0,
    }))
    .sort((a, b) => b.reads - a.reads)
    .slice(0, 6);

  // 5. Summary & Black-Hole Findings
  const sysCat = bCats.find((c) => c.key === 'system');
  const baselineTokens = Number(sysCat?.approx_tokens || 0);
  const skillTokens = Number(skillCat?.approx_tokens || 0);
  const toolResultTokens = Number(toolResCat?.approx_tokens || 0);
  const idleMcp = mcpAudit.filter((m) => m.calls === 0 && m.schema_tokens > 0);
  const idleMcpTokens = idleMcp.reduce((a, m) => a + m.schema_tokens, 0);
  const repeatedReadTokens = repeatedFiles.reduce((a, f) => a + f.est_wasted_tokens, 0);
  const idleOverheadTokens = idleMcpTokens + repeatedReadTokens;
  const baselinePct = Math.round((baselineTokens / activeCtx) * 1000) / 10;

  const blackHoles = [];
  if (idleMcp.length > 0 && idleMcpTokens >= 800) {
    const topNames = idleMcp.slice(0, 3).map((m) => `${m.name}(${m.tool_count} tools)`).join(', ');
    blackHoles.push({
      code: 'idle_mcp_schemas',
      severity: idleMcpTokens >= 6000 ? 'high' : 'medium',
      title: `${idleMcp.length} 个已启用 MCP 插件本会话 0 调用（≈${Math.round(idleMcpTokens / 100) / 10}k schema tok）`,
      title_en: `${idleMcp.length} enabled MCP server(s) had 0 calls (≈${Math.round(idleMcpTokens / 100) / 10}k schema tok)`,
      detail: `未调用插件：${topNames}。每个已启用 MCP 工具的 JSON Schema 都会常驻上下文基线。`,
      detail_en: `Unused MCP servers: ${topNames}. Their tool schemas stay resident in the prompt baseline.`,
      wasted_tokens: idleMcpTokens,
      suggestion: '在 Plugins Manager 中暂时关闭当前项目不需要的 MCP 插件，可立刻腾出基线上下文并降低冷启动费用。',
      suggestion_en: 'Disable unused MCP plugins in Plugins Manager to reclaim baseline context tokens.',
    });
  }

  if (repeatedFiles.length > 0) {
    const topF = repeatedFiles[0];
    blackHoles.push({
      code: 'repeated_file_reads',
      severity: topF.reads >= 5 ? 'high' : 'medium',
      title: `${repeatedFiles.length} 个文件被重复读取（最高 ${topF.basename} ×${topF.reads} 次）`,
      title_en: `${repeatedFiles.length} file(s) read repeatedly (top: ${topF.basename} ×${topF.reads})`,
      detail: `估算额外消耗 ≈${Math.round(repeatedReadTokens / 100) / 10}k tokens；热点文件：${repeatedFiles.slice(0, 3).map((f) => `${f.basename}(×${f.reads})`).join('、')}。`,
      detail_en: `Estimated ≈${Math.round(repeatedReadTokens / 100) / 10}k redundant tokens across ${repeatedFiles.slice(0, 3).map((f) => `${f.basename}(×${f.reads})`).join(', ')}.`,
      wasted_tokens: repeatedReadTokens,
      step_idx: topF.last_idx || null,
      suggestion: '读取大文件时指定 StartLine/EndLine 精确范围，或将高频核心接口摘要沉淀至项目规则文件。',
      suggestion_en: 'Use StartLine/EndLine ranges for large files or summarize core interfaces in workspace rules.',
    });
  }

  const heavyTool = toolRoi.find((t) => t.status === 'heavy_drain');
  if (heavyTool && heavyTool.total_tokens >= 15000) {
    blackHoles.push({
      code: 'heavy_tool_drain',
      severity: heavyTool.share_pct >= 35 ? 'high' : 'medium',
      title: `工具 \`${heavyTool.name}\` 单项占用 ${heavyTool.share_pct}% 上下文（≈${Math.round(heavyTool.total_tokens / 100) / 10}k tok）`,
      title_en: `Tool \`${heavyTool.name}\` consumes ${heavyTool.share_pct}% of active context (≈${Math.round(heavyTool.total_tokens / 100) / 10}k tok)`,
      detail: `共调用 ${heavyTool.calls} 次，平均每次注入 ≈${Math.round(heavyTool.avg_tokens_per_call / 100) / 10}k tokens。`,
      detail_en: `${heavyTool.calls} calls averaging ≈${Math.round(heavyTool.avg_tokens_per_call / 100) / 10}k tokens per call.`,
      wasted_tokens: Math.round(heavyTool.total_tokens * 0.4),
      suggestion: '对命令输出加上 `| head -n 60` / `--quiet` 过滤，避免长日志刷爆上下文窗口。',
      suggestion_en: 'Pipe verbose command outputs through `| head` or `--quiet` to avoid context bloat.',
    });
  }

  const reloadedSkills = skillsAudit.filter((s) => s.loads >= 2);
  if (reloadedSkills.length > 0) {
    blackHoles.push({
      code: 'reloaded_skills',
      severity: 'info',
      title: `${reloadedSkills.length} 个 Skill 在会话中被重复加载（${reloadedSkills[0].name} ×${reloadedSkills[0].loads}）`,
      title_en: `${reloadedSkills.length} skill(s) reloaded multiple times (${reloadedSkills[0].name} ×${reloadedSkills[0].loads})`,
      detail: '同一份 SKILL.md 在未压缩前重复读入会造成冗余上下文占用。',
      detail_en: 'Re-reading the same SKILL.md before compaction duplicates instructions in context.',
      wasted_tokens: Math.round(reloadedSkills.reduce((a, s) => a + s.tokens * Math.max(0, s.loads - 1) * 0.5, 0)),
      suggestion: '仅在执行 /compact 压缩之后按需重新读取 SKILL.md。',
      suggestion_en: 'Only re-read SKILL.md after a context compaction event.',
    });
  }

  const estIdleCostUsd = Math.round(((idleOverheadTokens / 1_000_000) * inRate) * 1000) / 1000;
  const overheadRatio = idleOverheadTokens / activeCtx;
  const efficiencyGrade = overheadRatio <= 0.05 && blackHoles.filter((b) => b.severity === 'high').length === 0
    ? 'A'
    : overheadRatio <= 0.14
      ? 'B'
      : overheadRatio <= 0.25
        ? 'C'
        : 'D';

  return {
    summary: {
      baseline_tokens: baselineTokens,
      baseline_pct: baselinePct,
      skill_tokens: skillTokens,
      mcp_schema_tokens: inv.total_mcp_schema_tokens,
      rule_tokens: inv.total_rule_tokens,
      tool_result_tokens: toolResultTokens,
      idle_overhead_tokens: idleOverheadTokens,
      idle_cost_usd: estIdleCostUsd,
      idle_mcp_count: idleMcp.length,
      total_mcp_count: mcpAudit.length,
      efficiency_grade: efficiencyGrade,
    },
    mcp_servers: mcpAudit,
    rules: (inv.rules || []).slice(0, 8),
    skills: skillsAudit,
    tool_roi: toolRoi,
    repeated_files: repeatedFiles,
    black_holes: blackHoles,
  };
}
