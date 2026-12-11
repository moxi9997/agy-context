/**
 * AGY Context — 5-Dimension Session Health Doctor & Tailored /compact Generator.
 * Pure domain logic with zero I/O or external dependencies.
 */

function collapseWsLocal(s, maxLen = 64) {
  const clean = String(s || '').replace(/\s+/g, ' ').trim();
  if (!maxLen || clean.length <= maxLen) return clean;
  return clean.slice(0, maxLen - 1) + '…';
}

export function computeSessionHealth(data) {
  const ctx = data?.context || {};
  const stats = data?.stats || {};
  const files = data?.files?.items || [];
  const cmds = data?.commands || { total: 0, failed: 0 };
  const uts = data?.user_turns || [];
  const drops = ctx.cache_drop_events || [];
  const heavy = ctx.heaviest_steps || [];

  const hitRate = Number(ctx.avg_cache_hit_rate || 0);
  const usagePct = Number(ctx.usage_pct || 0);
  const failCnt = Number(stats.failure_count || 0);
  const retrySec = Number(ctx.retry_duration_sec || 0);
  const cmdFailed = Number(cmds.failed || 0);
  const avgTps = Number(ctx.avg_tps || 0);
  const ttfts = uts.map((u) => Number(u.ttft_s || 0)).filter((v) => v > 0);
  const avgTtft = ttfts.length ? ttfts.reduce((a, b) => a + b, 0) / ttfts.length : 0;

  // 1. Cache efficiency (max 30)
  let cacheScore = 30;
  if ((ctx.turns || []).length >= 2) {
    cacheScore = hitRate >= 0.90 ? 30 : hitRate >= 0.80 ? 25 : hitRate >= 0.65 ? 19 : hitRate >= 0.45 ? 12 : 6;
    cacheScore = Math.max(0, cacheScore - Math.min(10, drops.length * 3));
  }

  // 2. Context window headroom (max 25)
  const winScore = usagePct <= 55 ? 25 : usagePct <= 70 ? 21 : usagePct <= 80 ? 16 : usagePct <= 90 ? 9 : 4;

  // 3. Stability / retries & failed commands (max 20)
  let stabScore = 20 - Math.min(14, failCnt * 3) - Math.min(6, cmdFailed * 2);
  if (retrySec >= 120) stabScore -= 3;
  stabScore = Math.max(0, stabScore);

  // 4. Context lean efficiency: repeated reads & giant tool outputs (max 15)
  const repeatedReads = files
    .filter((f) => Number(f.read || 0) >= 3)
    .sort((a, b) => (b.read || 0) - (a.read || 0));
  const giantSteps = heavy.filter((h) => Number(h.approx_tokens || 0) >= 18_000);
  const effScore = Math.max(0, 15 - Math.min(9, repeatedReads.length * 3) - Math.min(6, giantSteps.length * 2));

  // 5. Speed / responsiveness (max 10)
  let speedScore = 10;
  if (avgTps > 0 && avgTps < 40) speedScore -= 4;
  else if (avgTps > 0 && avgTps < 80) speedScore -= 2;
  if (avgTtft > 15) speedScore -= 4;
  else if (avgTtft > 8) speedScore -= 2;
  speedScore = Math.max(0, speedScore);

  const score = Math.max(0, Math.min(100, Math.round(cacheScore + winScore + stabScore + effScore + speedScore)));
  const grade = score >= 88 ? 'A' : score >= 72 ? 'B' : score >= 55 ? 'C' : 'D';
  const label = score >= 88 ? '优秀' : score >= 72 ? '良好' : score >= 55 ? '需关注' : '建议优化';
  const label_en = score >= 88 ? 'Excellent' : score >= 72 ? 'Good' : score >= 55 ? 'Fair' : 'Needs Attention';

  const findings = [];
  if (repeatedReads.length) {
    const top = repeatedReads[0];
    const estWasted = (top.read - 1) * 4000;
    findings.push({
      id: 'repeated_reads',
      severity: top.read >= 5 ? 'high' : 'medium',
      title: `重复读取同一文件：${top.basename}（读取 ${top.read} 次）`,
      title_en: `Repeated reads on ${top.basename} (${top.read}× read)`,
      detail: `共检测到 ${repeatedReads.length} 个文件被重复读取 ≥3 次，建议按行号范围读取或避免反复整文件读入。`,
      detail_en: `${repeatedReads.length} file(s) read ≥3 times; use targeted StartLine/EndLine ranges to avoid context bloat.`,
      wasted_tokens: estWasted,
      wasted_sec: 0,
      action_tab: 'activity',
      step_idx: top.last_idx || null,
    });
  }
  if (drops.length) {
    const worst = drops.slice().sort((a, b) => (b.lost_cache_tokens || 0) - (a.lost_cache_tokens || 0))[0];
    const totalLost = drops.reduce((acc, d) => acc + Number(d.lost_cache_tokens || 0), 0);
    findings.push({
      id: 'cache_drops',
      severity: totalLost >= 80_000 || drops.length >= 3 ? 'high' : 'medium',
      title: `缓存跌落 ${drops.length} 次（主要原因：${worst.cause_label}）`,
      title_en: `${drops.length} cache drop(s) (top cause: ${worst.cause_code})`,
      detail: `累计估算失效 ≈${Math.round(totalLost / 1000)}k tok；最严重一次在步骤 #${worst.step_index}。`,
      detail_en: `Estimated ≈${Math.round(totalLost / 1000)}k cached tokens invalidated; largest drop at step #${worst.step_index}.`,
      wasted_tokens: totalLost,
      wasted_sec: 0,
      action_tab: 'context',
      step_idx: worst.step_index || null,
    });
  }
  if (failCnt >= 2 || retrySec >= 30 || cmdFailed >= 2) {
    findings.push({
      id: 'retries_and_errors',
      severity: retrySec >= 120 || failCnt >= 5 ? 'high' : 'medium',
      title: `失败与重试损耗：API 重试 ${failCnt} 次 / 命令失败 ${cmdFailed} 次`,
      title_en: `Stability overhead: ${failCnt} API retries / ${cmdFailed} failed commands`,
      detail: retrySec > 0 ? `累计白等约 ${Math.round(retrySec)}s，建议检查网络代理稳定性或拆分高风险命令。` : '建议拆分易失败命令并在前置步骤做轻量预检。',
      detail_en: retrySec > 0 ? `Lost ~${Math.round(retrySec)}s in retry backoff; check proxy health or split risky commands.` : 'Split failing commands and run lightweight pre-flight checks first.',
      wasted_tokens: 0,
      wasted_sec: Math.round(retrySec),
      action_tab: 'live',
      step_idx: stats.last_error?.idx || null,
    });
  }
  if (usagePct >= 72) {
    findings.push({
      id: 'window_pressure',
      severity: usagePct >= 85 ? 'high' : 'medium',
      title: `上下文窗口接近压缩线（已占用 ${usagePct}%）`,
      title_en: `Context window approaching compaction (${usagePct}% used)`,
      detail: ctx.turns_remaining_to_80 === 0
        ? '已超过 80% 警戒线，建议立即复制下方定制 /compact 指令压缩历史上下文。'
        : `预计距 80% 压缩线仅剩约 ${ctx.turns_remaining_to_80 ?? '数'} 轮，建议提前规划压缩点。`,
      detail_en: ctx.turns_remaining_to_80 === 0
        ? 'Past the 80% line; copy the tailored /compact prompt below to reclaim headroom.'
        : `~${ctx.turns_remaining_to_80 ?? 'few'} turns remaining until 80%; plan a compaction point soon.`,
      wasted_tokens: 0,
      wasted_sec: 0,
      action_tab: 'context',
      step_idx: null,
    });
  }
  if (giantSteps.length) {
    const h0 = giantSteps[0];
    findings.push({
      id: 'heavy_steps',
      severity: 'info',
      title: `存在大体积单步输出：#${h0.step_index} ${h0.label}（≈${Math.round(h0.approx_tokens / 1000)}k tok）`,
      title_en: `Heavy single-step payload: #${h0.step_index} ${h0.label} (≈${Math.round(h0.approx_tokens / 1000)}k tok)`,
      detail: `共 ${giantSteps.length} 个步骤单次注入 ≥18k tok，建议日志/命令输出先过滤或截断再回传。`,
      detail_en: `${giantSteps.length} step(s) injected ≥18k tokens; filter or pipe verbose command output first.`,
      wasted_tokens: h0.approx_tokens,
      wasted_sec: 0,
      action_tab: 'live',
      step_idx: h0.step_index || null,
    });
  }

  const editedFiles = files.filter((f) => (f.edit || 0) + (f.write || 0) > 0).slice(0, 5).map((f) => f.basename);
  const goalSnippet = collapseWsLocal(String(ctx.last_user_prompt || data?.session?.title || ''), 64);
  const compactParts = [];
  if (goalSnippet) compactParts.push(`当前目标「${goalSnippet}」`);
  if (editedFiles.length) compactParts.push(`关键改动文件：${editedFiles.join(', ')}`);
  compactParts.push('保留未完成计划、关键结论与报错根因，丢弃已完成的中间读文件全文与历史重试日志');
  const smartCompactCmd = `/compact 请压缩上下文并保留：${compactParts.join('；')}。`;

  return {
    score,
    grade,
    label,
    label_en,
    dimensions: [
      { key: 'cache', label: '缓存效率', label_en: 'Cache', score: cacheScore, max: 30 },
      { key: 'window', label: '窗口余量', label_en: 'Headroom', score: winScore, max: 25 },
      { key: 'stability', label: '稳定度', label_en: 'Stability', score: stabScore, max: 20 },
      { key: 'efficiency', label: '精简度', label_en: 'Lean Context', score: effScore, max: 15 },
      { key: 'speed', label: '响应速度', label_en: 'Speed', score: speedScore, max: 10 },
    ],
    findings: findings.slice(0, 5),
    smart_compact_cmd: smartCompactCmd,
  };
}
