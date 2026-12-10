// Global Period Review Report (Weekly / Monthly / Daily Markdown Export + Privacy Redaction)
function redactReportText(input) {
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

function buildPeriodReportMarkdown(analytics, { redact = true } = {}) {
  if (!analytics || !analytics.kpi) {
    return trApp('# AGY Context 周期复盘报告\n\n暂无统计数据。', '# AGY Context Period Review Report\n\nNo analytics data available.');
  }
  const clean = (v) => (redact ? redactReportText(v) : String(v ?? ''));
  const k = analytics.kpi;
  const pc = analytics.period_compare || {};
  const d = pc.deltas || {};
  const rangeMap = {
    today: trApp('近 24 小时日报', '24-Hour Daily Report'),
    '7d': trApp('近 7 天周报', '7-Day Weekly Report'),
    '30d': trApp('近 30 天月报', '30-Day Monthly Report'),
    all: trApp('全量历史总览', 'All-Time Summary'),
  };
  const rangeTitle = rangeMap[analytics.range] || analytics.range;
  const fmtSignedPct = (v) => (v > 0 ? `+${v}%` : `${v}%`);
  const fmtSignedPp = (v) => (v > 0 ? `+${v}pp` : `${v}pp`);

  const lines = [];
  lines.push(`# AGY Context · ${rangeTitle}`);
  lines.push('');
  lines.push(`- **${trApp('生成时间', 'Generated')}**: ${new Date().toLocaleString()}${redact ? trApp('（已启用隐私脱敏）', ' (Privacy Redaction On)') : ''}`);
  lines.push(`- **${trApp('统计窗口', 'Window')}**: \`${analytics.range}\``);
  lines.push('');

  lines.push(`## ${trApp('一、核心指标与环比趋势', '1. Core KPIs & Period-over-Period Trends')}`);
  lines.push('');
  lines.push(`| ${trApp('指标', 'Metric')} | ${trApp('本期数值', 'Current')} | ${trApp('环比上期', 'vs Previous')} |`);
  lines.push('| --- | --- | --- |');
  lines.push(`| ${trApp('会话总数', 'Sessions')} | ${k.session_count} (${trApp('运行中', 'running')} ${k.running_count}) | ${pc.has_prev ? fmtSignedPct(d.sessions_pct || 0) : '—'} |`);
  lines.push(`| ${trApp('累计 Token', 'Total Tokens')} | ${ve(k.total_tokens)} (${k.total_turns || 0} ${trApp('轮', 'turns')}) | ${pc.has_prev ? fmtSignedPct(d.tokens_pct || 0) : '—'} |`);
  lines.push(`| ${trApp('估算参考费用', 'Estimated Cost')} | ${fmtCostApp(k.estimated_cost_usd)} | ${pc.has_prev ? fmtSignedPct(d.cost_pct || 0) : '—'} |`);
  lines.push(`| ${trApp('缓存命中已省费用', 'Cache Savings')} | ${fmtCostApp(k.estimated_cache_savings_usd || 0)} (${k.cache_savings_pct || 0}%) | — |`);
  lines.push(`| ${trApp('平均缓存命中率', 'Avg Cache Hit')} | ${uo(k.avg_cache_hit_rate)} | ${pc.has_prev ? fmtSignedPp(d.cache_pp || 0) : '—'} |`);
  lines.push(`| ${trApp('平均吐字速度', 'Avg Speed')} | ${k.avg_tps || 0} tok/s | — |`);
  lines.push(`| ${trApp('工具调用 / 活跃时长', 'Tool Calls / Active Time')} | ${ve(k.total_tool_calls)} / ${Re(k.total_active_sec)} | — |`);
  lines.push(`| ${trApp('累计失败重试', 'API Retries')} | ${k.total_failures} | ${pc.has_prev ? fmtSignedPct(d.failures_pct || 0) : '—'} |`);
  lines.push('');

  const models = analytics.top_models || [];
  if (models.length) {
    lines.push(`## ${trApp('二、模型效率与费用分布', '2. Model Efficiency & Cost Breakdown')}`);
    lines.push('');
    lines.push(`| ${trApp('模型', 'Model')} | ${trApp('轮次占比', 'Turns Share')} | ${trApp('缓存命中率', 'Cache Hit')} | ${trApp('均速 TPS', 'Avg TPS')} | ${trApp('参考费用', 'Est. Cost')} |`);
    lines.push('| --- | --- | --- | --- | --- |');
    for (const m of models) {
      lines.push(`| \`${clean(m.name)}\` | ${m.turns} (${m.pct}%) | ${uo(m.cache_hit_rate || 0)} | ${m.avg_tps || 0} t/s | ${fmtCostApp(m.cost_usd || 0)} |`);
    }
    lines.push('');
  }

  const projs = analytics.projects || [];
  if (projs.length) {
    lines.push(`## ${trApp('三、项目工作区排行', '3. Top Workspaces')}`);
    lines.push('');
    lines.push(`| ${trApp('项目', 'Workspace')} | ${trApp('会话数', 'Sessions')} | Token | ${trApp('缓存命中', 'Cache Hit')} | ${trApp('参考费用', 'Est. Cost')} |`);
    lines.push('| --- | --- | --- | --- | --- |');
    for (const p of projs.slice(0, 10)) {
      lines.push(`| ${clean(p.name)} | ${p.sessions} | ${ve(p.tokens)} | ${uo(p.cache_hit_rate || 0)} | ${fmtCostApp(p.cost_usd || 0)} |`);
    }
    lines.push('');
  }

  const topSess = (analytics.sessions || []).slice().sort((a, b) => (b.total_tokens || 0) - (a.total_tokens || 0)).slice(0, 10);
  if (topSess.length) {
    lines.push(`## ${trApp('四、高消耗会话清单 (Top 10)', '4. Heaviest Sessions (Top 10)')}`);
    lines.push('');
    lines.push(`| ${trApp('会话标题', 'Session')} | ${trApp('项目', 'Workspace')} | Token | ${trApp('缓存命中', 'Cache Hit')} | ${trApp('费用', 'Cost')} |`);
    lines.push('| --- | --- | --- | --- | --- |');
    for (const s of topSess) {
      const ttl = clean(s.title).replace(/\|/g, '\\|').slice(0, 48);
      lines.push(`| ${ttl} | ${clean(s.workspace)} | ${ve(s.total_tokens)} | ${uo(s.cache_hit_rate)} | ${fmtCostApp(s.estimated_cost_usd)} |`);
    }
    lines.push('');
  }

  return lines.join('\n');
}

function renderReportModal() {
  if (!C.reportModalOpen) return '';
  const redact = C.reportRedact !== false;
  const md = buildPeriodReportMarkdown(C.analytics, { redact });
  return `
    <div id="rptBackdrop" class="upd-backdrop">
      <div class="upd-modal" style="max-width:620px">
        <div class="upd-hdr">
          <span>${trApp('导出全局周期复盘报告', 'Export Period Review Report')}</span>
          <button id="btnCloseRpt" class="btn">×</button>
        </div>
        <label style="display:flex;align-items:center;gap:6px;font-size:12px;color:var(--muted);cursor:pointer">
          <input type="checkbox" id="chkRptRedact" ${redact ? 'checked' : ''} />
          ${trApp('隐私脱敏（自动隐藏用户名路径、邮箱与疑似密钥）', 'Privacy Redaction (mask usernames, emails & API keys)')}
        </label>
        <pre class="rpt-pre">${K(md)}</pre>
        <div style="display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap">
          <button class="btn" id="btnDlRptMd">${trApp('下载 .md', 'Download .md')}</button>
          <button class="btn active" id="btnCopyRptMd">${C.reportCopied ? trApp('已复制 ✓', 'Copied ✓') : trApp('复制 Markdown', 'Copy Markdown')}</button>
        </div>
      </div>
    </div>`;
}
