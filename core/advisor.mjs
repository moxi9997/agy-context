/**
 * AGY Context — Cross-Session Savings & Workflow Advisor Engine (Antigravity).
 * Pure deterministic local analyzer that aggregates period-wide cache drops, retry storms,
 * window bloat, and repeatedly read files into quantified dollar waste + copy-ready AGENTS.md rules.
 */

import { getModelPricing } from './pricing.mjs';

const CAUSE_LABELS = {
  model_switch: { zh: '会话中途切换模型', en: 'Mid-session model switch' },
  compaction: { zh: '触发上下文压缩', en: 'Context compaction' },
  ttl_expired: { zh: '超过缓存 TTL 过期', en: 'Prompt cache TTL expired' },
  large_injection: { zh: '大体积工具输出注入', en: 'Large tool output injection' },
  prefix_shift: { zh: '前缀偏移/规则变动', en: 'Prompt prefix shift' },
};

/**
 * Compute period-wide savings & workflow optimization advice from Antigravity session telemetry.
 * @param {object} params
 * @param {Array} params.sessions - Session summary cards from `readAnalytics`.
 * @param {Array} params.cacheDrops - Flattened list of `{ conversation_id, session_title, model, cause_code, lost_cache_tokens }`.
 * @param {Array} params.hotFiles - Repeatedly read files `{ path, basename, reads, sessions }`.
 * @param {Array} params.models - Aggregated model efficiency rows from `readAnalytics`.
 * @param {object} [params.customPricing]
 */
export function computeGlobalAdvisor({
  sessions = [],
  cacheDrops = [],
  hotFiles = [],
  models = [],
  customPricing = null,
} = {}) {
  const totalSessions = sessions.length;
  if (!totalSessions) {
    return {
      ok: true,
      grade: 'A',
      avoidable_cost_usd: 0,
      avoidable_tokens: 0,
      cache_drop_count: 0,
      top_drop_cause: null,
      cause_breakdown: [],
      hot_files: [],
      bloated_sessions: [],
      retry_sessions: [],
      recommendations: [],
      rule_snippet: '',
    };
  }

  // 1. Quantify cache-drop avoidable spend by root cause
  const causeMap = new Map();
  let dropAvoidableUsd = 0;
  let dropLostTokens = 0;
  const sessionDropUsd = new Map();

  for (const ev of cacheDrops) {
    const code = String(ev.cause_code || 'prefix_shift');
    const lost = Math.max(0, Number(ev.lost_cache_tokens || 0));
    const [inRate, cacheRate] = getModelPricing(ev.model || '', customPricing);
    const deltaRate = Math.max(0, inRate - cacheRate);
    // Compaction is healthy housekeeping; count avoidable waste for non-compaction drops
    const usd = code === 'compaction' ? 0 : (lost / 1_000_000) * deltaRate;
    if (code !== 'compaction') {
      dropAvoidableUsd += usd;
      dropLostTokens += lost;
    }
    const rec = causeMap.get(code) || {
      code,
      label: CAUSE_LABELS[code]?.zh || code,
      label_en: CAUSE_LABELS[code]?.en || code,
      count: 0,
      lost_tokens: 0,
      avoidable_usd: 0,
    };
    rec.count++;
    rec.lost_tokens += lost;
    rec.avoidable_usd += usd;
    causeMap.set(code, rec);

    if (ev.conversation_id && usd > 0) {
      sessionDropUsd.set(ev.conversation_id, (sessionDropUsd.get(ev.conversation_id) || 0) + usd);
    }
  }

  const totalDrops = cacheDrops.length;
  const causeBreakdown = Array.from(causeMap.values())
    .map((c) => ({
      ...c,
      avoidable_usd: Math.round(c.avoidable_usd * 1000) / 1000,
      share_pct: totalDrops > 0 ? Math.round((c.count / totalDrops) * 1000) / 10 : 0,
    }))
    .sort((a, b) => b.avoidable_usd - a.avoidable_usd || b.count - a.count);

  const topCause = causeBreakdown.find((c) => c.code !== 'compaction') || causeBreakdown[0] || null;

  // 2. Identify bloated sessions (> 75% of 512K window) & retry-heavy sessions
  const bloatedSessions = sessions
    .filter((s) => Number(s.usage_pct_512 || 0) >= 75)
    .sort((a, b) => (b.usage_pct_512 || 0) - (a.usage_pct_512 || 0))
    .slice(0, 5)
    .map((s) => ({
      conversation_id: s.conversation_id,
      title: s.title,
      usage_pct_512: s.usage_pct_512,
      active_context_tokens: s.active_context_tokens,
      estimated_cost_usd: s.estimated_cost_usd,
    }));

  const retrySessions = sessions
    .filter((s) => Number(s.failure_count || 0) >= 3)
    .sort((a, b) => (b.failure_count || 0) - (a.failure_count || 0))
    .slice(0, 5)
    .map((s) => ({
      conversation_id: s.conversation_id,
      title: s.title,
      failure_count: s.failure_count,
    }));

  // 3. Hot repeatedly-read files across sessions
  const topHotFiles = hotFiles
    .filter((f) => Number(f.reads || 0) >= 4)
    .sort((a, b) => b.reads - a.reads || b.sessions - a.sessions)
    .slice(0, 6);

  const repeatedReadTok = topHotFiles.reduce((acc, f) => acc + Math.max(0, (f.reads - f.sessions) * 2600), 0);
  const avgModel = models[0]?.name || sessions[0]?.model || '';
  const [avgInRate] = getModelPricing(avgModel, customPricing);
  const repeatedReadUsd = (repeatedReadTok / 1_000_000) * avgInRate;

  const avoidableCostUsd = Math.round((dropAvoidableUsd + repeatedReadUsd) * 100) / 100;
  const avoidableTokens = dropLostTokens + repeatedReadTok;

  // 4. Build Top Prioritized Actionable Recommendations
  const recommendations = [];

  if (topCause && topCause.code !== 'compaction' && topCause.count > 0) {
    const worstDropCid = Array.from(sessionDropUsd.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] || '';
    recommendations.push({
      id: `cause_${topCause.code}`,
      severity: topCause.avoidable_usd >= 0.5 || topCause.count >= 4 ? 'high' : 'medium',
      impact_usd: Math.round(topCause.avoidable_usd * 100) / 100,
      target_session_id: worstDropCid,
      title: `首要缓存失血源：「${topCause.label}」占比 ${topCause.share_pct}%（${topCause.count} 次）`,
      title_en: `Top cache drain: "${topCause.label_en}" (${topCause.share_pct}%, ${topCause.count}×)`,
      detail: `累计失效 ≈${Math.round(topCause.lost_tokens / 1000)}k 缓存 Token，估算多花 $${topCause.avoidable_usd.toFixed(2)}。`,
      detail_en: `Invalidated ≈${Math.round(topCause.lost_tokens / 1000)}k cached tokens (est. $${topCause.avoidable_usd.toFixed(2)} extra spend).`,
      action:
        topCause.code === 'model_switch'
          ? '单次长会话尽量固定同一模型；确需换模型时先新开对话或执行 /compact。'
          : topCause.code === 'large_injection'
            ? '读取大文件加 StartLine/EndLine，长命令加 `| head -n 60` 避免单步刷爆前缀。'
            : topCause.code === 'ttl_expired'
              ? '高频开发段集中完成同主题任务，长停顿后优先新开简洁会话。'
              : '保持项目规则与 MCP 工具列表稳定，避免会话中途改动前置提示。',
      action_en:
        topCause.code === 'model_switch'
          ? 'Stick to one model per long session, or start a fresh thread when switching.'
          : topCause.code === 'large_injection'
            ? 'Scope large file reads with StartLine/EndLine and pipe noisy commands through `| head`.'
            : topCause.code === 'ttl_expired'
              ? 'Batch related edits in active windows; start a fresh session after long idle breaks.'
              : 'Keep rules and active MCP toolsets stable mid-session.',
    });
  }

  if (topHotFiles.length > 0) {
    const topNames = topHotFiles.slice(0, 3).map((f) => `${f.basename}(×${f.reads})`).join('、');
    recommendations.push({
      id: 'hot_repeated_files',
      severity: topHotFiles[0].reads >= 10 ? 'high' : 'medium',
      impact_usd: Math.round(repeatedReadUsd * 100) / 100,
      target_session_id: topHotFiles[0].last_session_id || '',
      title: `${topHotFiles.length} 个核心文件跨会话被反复读取（${topNames}）`,
      title_en: `${topHotFiles.length} core file(s) repeatedly re-read (${topHotFiles.slice(0, 3).map((f) => `${f.basename} ×${f.reads}`).join(', ')})`,
      detail: `估算重复读取消耗 ≈${Math.round(repeatedReadTok / 1000)}k tokens。将这些文件的接口摘要写入项目规则可显著提速并省钱。`,
      detail_en: `Estimated ≈${Math.round(repeatedReadTok / 1000)}k redundant tokens. Document their key interfaces in workspace rules.`,
      action: '点击下方「复制 AGENTS.md 优化规则」直接贴入项目规则，约束分段读取与热点摘要。',
      action_en: 'Copy the generated AGENTS.md rule snippet below into your project workspace.',
    });
  }

  if (bloatedSessions.length > 0) {
    const worst = bloatedSessions[0];
    recommendations.push({
      id: 'window_bloat',
      severity: worst.usage_pct_512 >= 85 ? 'high' : 'medium',
      impact_usd: 0,
      target_session_id: worst.conversation_id,
      title: `${bloatedSessions.length} 个会话上下文突破 75%（最高 ${worst.usage_pct_512}%）`,
      title_en: `${bloatedSessions.length} session(s) exceeded 75% context window (peak ${worst.usage_pct_512}%)`,
      detail: `最高占用会话：「${worst.title}」。高水位下每轮推理延迟与新输入成本都会加速攀升。`,
      detail_en: `Heaviest session: "${worst.title}". High context pressure increases TTFT and per-turn spend.`,
      action: '在 65%–75% 窗口水位主动执行 `/compact` 或使用健康体检生成的定制压缩指令。',
      action_en: 'Run `/compact` proactively around 65%–75% utilization.',
    });
  }

  if (retrySessions.length > 0) {
    const totalFails = retrySessions.reduce((a, s) => a + s.failure_count, 0);
    recommendations.push({
      id: 'retry_storms',
      severity: totalFails >= 10 ? 'high' : 'info',
      impact_usd: 0,
      target_session_id: retrySessions[0].conversation_id,
      title: `${retrySessions.length} 个会话出现高频 API 重试（累计 ${totalFails} 次）`,
      title_en: `${retrySessions.length} session(s) experienced retry storms (${totalFails} total retries)`,
      detail: `受影响最重：「${retrySessions[0].title}」（${retrySessions[0].failure_count} 次重试）。`,
      detail_en: `Most affected: "${retrySessions[0].title}" (${retrySessions[0].failure_count} retries).`,
      action: '长会话遇连续 429/503 时可适当暂停并行子 Agent 派发，或检查本地代理稳定性。',
      action_en: 'Throttle concurrent subagents or inspect proxy stability during 429/503 bursts.',
    });
  }

  // 5. Generate ready-to-paste AGENTS.md / Antigravity workspace rule snippet
  const hotFileList = topHotFiles.slice(0, 4).map((f) => `\`${f.path}\``).join('、');
  const ruleLines = [
    '# Context Efficiency Rules (Generated by AGY Context)',
    '',
    '- **Bounded Reads**: Always pass `StartLine` and `EndLine` when reading files > 200 lines; avoid re-reading unchanged files within the same turn.',
    '- **Concise Shell Output**: Pipe verbose build/test logs through `| tail -n 60` or use quiet flags to protect prompt cache prefixes.',
    '- **Proactive Compaction**: Run `/compact` before context utilization crosses 75% and keep the same model during a long debugging session.',
  ];
  if (hotFileList) {
    ruleLines.push(`- **Hotspot Files (Keep Interface Notes Handy)**: Frequently read across sessions — ${hotFileList}.`);
  }

  const totalSpend = sessions.reduce((a, s) => a + Number(s.estimated_cost_usd || 0), 0);
  const wasteRatio = totalSpend > 0.05 ? avoidableCostUsd / totalSpend : 0;
  const highCount = recommendations.filter((r) => r.severity === 'high').length;
  const grade = highCount === 0 && wasteRatio <= 0.06 ? 'A' : wasteRatio <= 0.16 && highCount <= 1 ? 'B' : wasteRatio <= 0.30 ? 'C' : 'D';

  return {
    ok: true,
    grade,
    avoidable_cost_usd: avoidableCostUsd,
    avoidable_tokens: avoidableTokens,
    cache_drop_count: totalDrops,
    top_drop_cause: topCause,
    cause_breakdown: causeBreakdown,
    hot_files: topHotFiles,
    bloated_sessions: bloatedSessions,
    retry_sessions: retrySessions,
    recommendations: recommendations.slice(0, 4),
    rule_snippet: ruleLines.join('\n'),
  };
}
