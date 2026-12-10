// Cross-Session A/B Comparison View (Side-by-Side Scorecard & Markdown Export)
async function runCompareApp(cidA, cidB) {
  const a = String(cidA || C.compareA || '').trim();
  const b = String(cidB || C.compareB || '').trim();
  C.compareA = a;
  C.compareB = b;
  C.compareOpen = true;
  if (!a || !b) {
    C.compareData = null;
    Ie();
    return;
  }
  C.compareLoading = true;
  Ie();
  try {
    const r = await Zr.callServerTool({
      name: 'compare_sessions',
      arguments: { session_a: a, session_b: b },
    });
    if (r?.structuredContent) C.compareData = r.structuredContent;
  } catch (err) {
    C.compareData = { ok: false, warning: String(err?.message || err) };
  }
  C.compareLoading = false;
  Ie();
}

function compareMetricMeta(key) {
  const map = {
    total_duration_s: { zh: '总活跃耗时', en: 'Total Duration', fmt: (v) => Re(v) },
    avg_ttft_s: { zh: '平均首字延迟 (TTFT)', en: 'Avg TTFT', fmt: (v) => `${Number(v || 0).toFixed(2)}s` },
    avg_tps: { zh: '平均吐字速度 (TPS)', en: 'Avg Speed (TPS)', fmt: (v) => `${Number(v || 0).toFixed(1)} t/s` },
    avg_cache_hit_rate: { zh: '平均缓存命中率', en: 'Avg Cache Hit', fmt: (v) => uo(v) },
    cache_drop_count: { zh: '缓存跌落次数', en: 'Cache Drops', fmt: (v) => `${v}` },
    cumulative_tokens: { zh: '累计 Token 总量', en: 'Cumulative Tokens', fmt: (v) => ve(v) },
    active_context_tokens: { zh: '当前上下文占用', en: 'Active Context', fmt: (v) => ve(v) },
    estimated_cost_usd: { zh: '估算参考费用', en: 'Estimated Cost', fmt: (v) => fmtCostApp(v) },
    estimated_cache_savings_usd: { zh: '缓存已省费用', en: 'Cache Savings', fmt: (v) => fmtCostApp(v) },
    failure_count: { zh: 'API 失败重试次数', en: 'API Retries', fmt: (v) => `${v}` },
    command_count: { zh: '终端命令数', en: 'Commands Run', fmt: (v) => `${v}` },
    file_count: { zh: '涉及文件数', en: 'Files Touched', fmt: (v) => `${v}` },
  };
  return map[key] || { zh: key, en: key, fmt: (v) => String(v) };
}

function buildCompareMarkdown(cmp) {
  if (!cmp?.ok || !cmp.a || !cmp.b) return '';
  const a = cmp.a, b = cmp.b;
  const lines = [
    `# AGY Context · ${trApp('会话 A/B 对比报告', 'Session A/B Comparison')}`,
    '',
    `- **Session A**: ${redactReportText(a.title)} (\`${a.model || '—'}\`, ${a.turn_count} ${trApp('轮', 'turns')})`,
    `- **Session B**: ${redactReportText(b.title)} (\`${b.model || '—'}\`, ${b.turn_count} ${trApp('轮', 'turns')})`,
    '',
    `| ${trApp('维度', 'Metric')} | Session A | Session B | ${trApp('差异', 'Delta')} | ${trApp('更优', 'Winner')} |`,
    '| --- | --- | --- | --- | --- |',
  ];
  for (const m of cmp.metrics || []) {
    const meta = compareMetricMeta(m.key);
    const label = trApp(meta.zh, meta.en);
    const win = m.better === 'a' ? 'A' : (m.better === 'b' ? 'B' : '—');
    const dp = m.delta_pct > 0 ? `+${m.delta_pct}%` : `${m.delta_pct}%`;
    lines.push(`| ${label} | ${meta.fmt(m.val_a)} | ${meta.fmt(m.val_b)} | ${dp} | ${win} |`);
  }
  return lines.join('\n');
}

function renderCompareView() {
  const sessions = C.analytics?.sessions || [];
  const opts = (selected) => sessions.map((s) =>
    `<option value="${K(s.conversation_id)}" ${s.conversation_id === selected ? 'selected' : ''}>${K(s.title.slice(0, 48))} · ${K(s.model || '—')} (${ve(s.total_tokens)})</option>`
  ).join('');

  const cmp = C.compareData;
  let bodyHtml = '';
  if (C.compareLoading) {
    bodyHtml = `<div class="loading">${trApp('正在加载两个会话的完整指标并计算差异…', 'Loading both sessions and computing metrics…')}</div>`;
  } else if (!C.compareA || !C.compareB) {
    bodyHtml = `<div class="loading">${trApp('请从上方选择两个会话（或在全局卡片列表点击「对比」）开始 A/B 量化分析。', 'Select two sessions above (or pick two session cards) to run an A/B comparison.')}</div>`;
  } else if (!cmp || !cmp.ok) {
    bodyHtml = `<div class="loading">${K(cmp?.warning || trApp('加载对比数据失败', 'Failed to load comparison data'))}</div>`;
  } else {
    const a = cmp.a, b = cmp.b;
    const winsA = (cmp.metrics || []).filter((m) => m.better === 'a').length;
    const winsB = (cmp.metrics || []).filter((m) => m.better === 'b').length;

    const rowsHtml = (cmp.metrics || []).map((m) => {
      const meta = compareMetricMeta(m.key);
      const maxV = Math.max(1e-9, Math.abs(m.val_a), Math.abs(m.val_b));
      const wA = Math.min(100, Math.round((Math.abs(m.val_a) / maxV) * 100));
      const wB = Math.min(100, Math.round((Math.abs(m.val_b) / maxV) * 100));
      const winBadgeA = m.better === 'a' ? `<span class="cmp-win">${trApp('更优', 'Better')}</span>` : '';
      const winBadgeB = m.better === 'b' ? `<span class="cmp-win">${trApp('更优', 'Better')}</span>` : '';
      const dpStr = m.delta_pct === 0 ? '0%' : (m.delta_pct > 0 ? `+${m.delta_pct}%` : `${m.delta_pct}%`);
      return `
        <div class="cmp-row">
          <div class="cmp-label">${K(trApp(meta.zh, meta.en))}</div>
          <div class="cmp-val-cell ${m.better === 'a' ? 'is-win' : ''}">
            <div class="cmp-val-top"><span class="mono">${K(meta.fmt(m.val_a))}</span>${winBadgeA}</div>
            <div class="cmp-bar-track"><div class="cmp-bar a" style="width:${wA}%"></div></div>
          </div>
          <div class="cmp-delta mono">${dpStr}</div>
          <div class="cmp-val-cell ${m.better === 'b' ? 'is-win' : ''}">
            <div class="cmp-val-top"><span class="mono">${K(meta.fmt(m.val_b))}</span>${winBadgeB}</div>
            <div class="cmp-bar-track"><div class="cmp-bar b" style="width:${wB}%"></div></div>
          </div>
        </div>`;
    }).join('');

    bodyHtml = `
      <div class="cmp-heads">
        <div class="card cmp-head-card a">
          <div class="card-hdr">
            <span class="cmp-tag a">SESSION A</span>
            <span class="card-sub">${trApp('占优项', 'Wins')}: ${winsA}</span>
          </div>
          <div style="font-size:14px;font-weight:700">${K(a.title)}</div>
          <div class="mono muted" style="font-size:11px">${K(a.model || '—')} · ${a.turn_count} ${trApp('轮', 'turns')} · #${a.total_steps} ${trApp('步', 'steps')}</div>
          <div style="display:flex;gap:6px;margin-top:4px;flex-wrap:wrap">
            <button class="btn" data-open-session="${K(a.conversation_id)}">${trApp('进入会话 A 复盘 ↗', 'Inspect Session A ↗')}</button>
          </div>
        </div>
        <div class="card cmp-head-card b">
          <div class="card-hdr">
            <span class="cmp-tag b">SESSION B</span>
            <span class="card-sub">${trApp('占优项', 'Wins')}: ${winsB}</span>
          </div>
          <div style="font-size:14px;font-weight:700">${K(b.title)}</div>
          <div class="mono muted" style="font-size:11px">${K(b.model || '—')} · ${b.turn_count} ${trApp('轮', 'turns')} · #${b.total_steps} ${trApp('步', 'steps')}</div>
          <div style="display:flex;gap:6px;margin-top:4px;flex-wrap:wrap">
            <button class="btn" data-open-session="${K(b.conversation_id)}">${trApp('进入会话 B 复盘 ↗', 'Inspect Session B ↗')}</button>
          </div>
        </div>
      </div>
      <div class="card">
        <div class="card-hdr">
          <span>${trApp('核心性能与成本量化对比', 'Performance & Cost Scorecard')}</span>
          <button class="btn" id="btnCopyCompareMd">${C.compareCopied ? trApp('已复制 ✓', 'Copied ✓') : trApp('复制对比 Markdown', 'Copy Comparison MD')}</button>
        </div>
        <div class="cmp-table">${rowsHtml}</div>
      </div>`;
  }

  return `
    <div class="wrap">
      <header class="topbar">
        <div class="top-left">
          <button class="btn" id="btnCloseCompare">← ${trApp('返回全局洞察', 'Back to Insights')}</button>
          <div class="brand">${trApp('会话 A/B 对比', 'Session A/B Compare')}</div>
        </div>
        <div class="top-left">
          <button class="btn" id="btnSwapCompare" title="${trApp('交换 A / B', 'Swap A / B')}">⇄ ${trApp('交换', 'Swap')}</button>
          <button class="btn" id="btnToggleLangApp">${getAppLang() === 'en' ? '中文' : 'EN'}</button>
        </div>
      </header>
      <section class="card">
        <div class="cmp-picker">
          <label class="cmp-pick-box">
            <span class="cmp-tag a">A</span>
            <select id="selCompareA" class="search-box" style="flex:1;min-width:200px">
              <option value="">${trApp('— 选择会话 A —', '— Pick Session A —')}</option>
              ${opts(C.compareA)}
            </select>
          </label>
          <label class="cmp-pick-box">
            <span class="cmp-tag b">B</span>
            <select id="selCompareB" class="search-box" style="flex:1;min-width:200px">
              <option value="">${trApp('— 选择会话 B —', '— Pick Session B —')}</option>
              ${opts(C.compareB)}
            </select>
          </label>
          <button class="btn active" id="btnRunCompare">${trApp('开始对比', 'Compare')}</button>
        </div>
      </section>
      ${bodyHtml}
    </div>`;
}
