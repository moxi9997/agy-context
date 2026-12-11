/**
 * AGY Context — Global Insights Overview Dashboard Renderer.
 * Renders KPI summary, 7-day trend, 8-week heatmap, multi-agent source & notes bar,
 * cache savings & 5h burn-rate strip, dual donuts, 4 rank columns, efficiency tables,
 * cross-agent full-text search, and interactive session cards wall.
 */

const RANK_PALETTE = ['#38bdf8', '#22c55e', '#f59e0b', '#a855f7', '#ec4899', '#60a5fa', '#34d399', '#fb923c'];

function renderKpiSection(analytics) {
  const kpi = analytics.kpi;
  const pc = analytics.period_compare || {};
  const deltas = pc.deltas || {};
  const hasPrev = Boolean(pc.has_prev);

  const badge = (val, unit, invert) => {
    if (!hasPrev || val === undefined || val === null) return '';
    const txt = val > 0 ? `+${val}${unit}` : `${val}${unit}`;
    const cls = val === 0 ? 'neutral' : (val > 0) !== invert ? 'good' : 'bad';
    return `<span class="kpi-delta ${cls}" title="${trApp('较上一同等周期变化', 'vs previous period')}">${txt}</span>`;
  };

  return `
    <div class="kpi-6">
      <div class="kpi-cell"><span class="k">${trApp('全部会话', 'Sessions')}${badge(deltas.sessions_pct, '%', false)}</span><span class="v">${kpi.session_count}</span><span class="s">${trApp('运行中', 'Running')} ${kpi.running_count}</span></div>
      <div class="kpi-cell"><span class="k">${trApp('Token 消耗', 'Tokens')}${badge(deltas.tokens_pct, '%', true)}</span><span class="v">${fmtTokApp(kpi.total_tokens)}</span><span class="s">${trApp('轮次', 'Turns')} ${kpi.total_turns || 0}</span></div>
      <div class="kpi-cell"><span class="k">${trApp('预估费用', 'Est. Cost')}${badge(deltas.cost_pct, '%', true)}</span><span class="v">${fmtCostApp(kpi.estimated_cost_usd)}</span><span class="s">${trApp('累计重试', 'Retries')} ${kpi.total_failures}${badge(deltas.failures_pct, '%', true)}</span></div>
      <div class="kpi-cell"><span class="k">${trApp('缓存命中', 'Cache Hit')}${badge(deltas.cache_pp, 'pp', false)}</span><span class="v">${fmtPctApp(kpi.avg_cache_hit_rate)}</span><span class="s">${kpi.session_count} ${trApp('个会话', 'sessions')}</span></div>
      <div class="kpi-cell"><span class="k">${trApp('工具调用', 'Tool Calls')}</span><span class="v">${fmtTokApp(kpi.total_tool_calls)}</span><span class="s">${trApp('工具耗时', 'Tool Time')} ${fmtDurApp(kpi.tool_sec)}</span></div>
      <div class="kpi-cell"><span class="k">${trApp('活跃时长', 'Active Time')}</span><span class="v">${fmtDurApp(kpi.total_active_sec)}</span><span class="s">${trApp('模型耗时', 'Model Time')} ${fmtDurApp(kpi.model_sec)}</span></div>
    </div>`;
}

function renderRankList(items, emptyText, colorOffset = 0, formatVal = (v) => `×${fmtTokApp(v)}`) {
  if (!items.length) return `<div class="dim">${emptyText}</div>`;
  const maxVal = Math.max(1, ...items.map(([, v]) => Number(v) || 0));
  return items
    .slice(0, 8)
    .map(([name, val], idx) => {
      const col = RANK_PALETTE[(idx + colorOffset) % RANK_PALETTE.length];
      const pct = Math.max(4, Math.round(((Number(val) || 0) / maxVal) * 100));
      return `
        <div class="r-item">
          <div class="r-top"><span class="r-name"><span class="sq" style="background:${col}"></span>${escHtmlApp(name)}</span><span class="r-val">${formatVal(val)}</span></div>
          <div class="r-bar"><div class="r-fill" style="width:${pct}%;background:${col}"></div></div>
        </div>`;
    })
    .join('');
}

function renderEfficiencyGrid(analytics) {
  const models = analytics.top_models || [];
  const projects = analytics.projects || [];
  if (!models.length && !projects.length) return '';
  const rateCls = (r) => (r >= 0.8 ? 'hi' : r >= 0.5 ? 'mid' : 'lo');

  return `
    <section class="eff-grid">
      <div class="card">
        <div class="card-hdr"><span>${trApp('模型缓存效率与费用榜', 'Model Cache Efficiency & Cost')}</span><span class="card-sub">${models.length} ${trApp('个模型', 'models')}</span></div>
        <div class="eff-tbl">${
          models
            .slice(0, 6)
            .map(
              (m) => `
          <div class="eff-row">
            <span class="eff-name" title="${escHtmlApp(m.name)}">${escHtmlApp(m.name)}</span>
            <span class="eff-pill">${m.turns} ${trApp('轮', 't')} (${m.pct}%)</span>
            <span class="eff-pill ${rateCls(m.cache_hit_rate || 0)}">${trApp('缓存', 'Hit')} ${fmtPctApp(m.cache_hit_rate || 0)}</span>
            <span class="eff-pill">${fmtCostApp(m.cost_usd || 0)}</span>
          </div>`,
            )
            .join('') || `<div class="dim">${trApp('暂无模型统计', 'No model stats')}</div>`
        }</div>
      </div>
      <div class="card">
        <div class="card-hdr"><span>${trApp('项目缓存效率与费用榜', 'Project Cache Efficiency & Cost')}</span><span class="card-sub">${projects.length} ${trApp('个项目', 'projects')}</span></div>
        <div class="eff-tbl">${
          projects
            .slice(0, 6)
            .map(
              (p) => `
          <div class="eff-row">
            <span class="eff-name" title="${escHtmlApp(p.name)}">${escHtmlApp(p.name)}</span>
            <span class="eff-pill">${p.sessions} ${trApp('会话', 'sess')}</span>
            <span class="eff-pill ${rateCls(p.cache_hit_rate || 0)}">${trApp('缓存', 'Hit')} ${fmtPctApp(p.cache_hit_rate || 0)}</span>
            <span class="eff-pill">${fmtCostApp(p.cost_usd || 0)}</span>
          </div>`,
            )
            .join('') || `<div class="dim">${trApp('暂无项目统计', 'No project stats')}</div>`
        }</div>
      </div>
    </section>`;
}

function renderCrossSearchCard() {
  const st = appState;
  const subText = st.xSearchLoading
    ? trApp('检索中…', 'Searching…')
    : st.xSearchRes
      ? trApp(
          `扫描 ${st.xSearchRes.scanned_sessions} 个会话 · 命中 ${st.xSearchRes.total_matches} 条`,
          `Scanned ${st.xSearchRes.scanned_sessions} sessions · ${st.xSearchRes.total_matches} hits`,
        )
      : trApp('跨 Agent 搜历史命令 / 报错 / 文件 / 提问', 'Search commands, errors, files & prompts across all agents');

  const kindBtns = [
    ['all', trApp('全部', 'All')],
    ['command', trApp('命令', 'Cmd')],
    ['error', trApp('报错', 'Error')],
    ['file', trApp('文件', 'File')],
    ['user', trApp('提问', 'Prompt')],
  ]
    .map(([k, lbl]) => `<button class="seg-btn ${(st.xSearchKind || 'all') === k ? 'active' : ''}" data-xkind="${k}">${lbl}</button>`)
    .join('');

  let resultsHtml = '';
  if (st.xSearchRes && st.xSearchQuery) {
    const items = st.xSearchRes.items || [];
    resultsHtml = `<div class="xsearch-list">${
      items.length
        ? items
            .map(
              (it) => `
          <div class="xsearch-hit k-${escHtmlApp(it.kind)}" data-open-hit="${escHtmlApp(it.conversation_id)}" data-hit-kind="${escHtmlApp(it.kind)}">
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap" class="mono">
              ${renderSourceBadge(it.source)}
              <span class="ws-tag">${it.kind === 'command' ? trApp('命令', 'Cmd') : it.kind === 'error' ? trApp('报错', 'Error') : it.kind === 'file' ? trApp('文件', 'File') : trApp('提问', 'Prompt')}</span>
              <strong>#${it.idx}</strong>
              <span style="font-weight:600;color:var(--text)">${escHtmlApp(it.session_title)}</span>
              <span class="ws-tag">${escHtmlApp(it.workspace)}</span>
              <span class="dim" style="margin-left:auto">${fmtTimeApp(it.created_ts)}</span>
            </div>
            <div style="font-size:11.5px;color:var(--text)">${escHtmlApp(it.summary)}</div>
            ${it.snippet && it.snippet !== it.summary ? `<div class="mono muted" style="font-size:10.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${escHtmlApp(it.snippet)}</div>` : ''}
          </div>`,
            )
            .join('')
        : `<div class="dim" style="padding:12px;text-align:center">${trApp('未在当前时间范围内找到匹配记录', 'No matches in the selected time range')}</div>`
    }</div>`;
  }

  return `
    <section class="card">
      <div class="card-hdr">
        <span>${trApp('跨会话全文检索', 'Cross-Session Full-Text Search')}</span>
        <span class="card-sub">${subText}</span>
      </div>
      <div class="xsearch-bar">
        <input id="crossSearchInput" class="search-box" type="search" value="${escHtmlApp(st.xSearchQuery || '')}" placeholder="${trApp('输入关键词按回车检索所有 Agent 历史会话（如 sqlite / 503 / ui.html）…', 'Type keywords & press Enter to search all agent sessions…')}" />
        <div class="seg-group">${kindBtns}</div>
        <button class="btn" id="btnRunCrossSearch">${st.xSearchLoading ? trApp('检索中…', 'Searching…') : trApp('检索', 'Search')}</button>
        ${st.xSearchQuery ? `<button class="btn" id="btnClrCrossSearch">${trApp('清空', 'Clear')}</button>` : ''}
      </div>
      ${resultsHtml}
    </section>`;
}

function renderGlobalOverview() {
  const analytics = appState.analytics;
  if (!analytics || !analytics.kpi) {
    return '<div class="loading">正在汇总 Antigravity 全局上下文洞察…</div>';
  }
  const kpi = analytics.kpi;
  const daily7d = analytics.daily_7d || [];
  const maxDayTok = Math.max(1e3, ...daily7d.map((d) => d.tokens || 0));
  const maxDayCost = Math.max(0.05, ...daily7d.map((d) => d.cost_usd || 0));

  // Keep .d7-col free of native `title` tooltips to avoid stuck macOS/Electron OS hover popups
  const d7BarsHtml = daily7d
    .map((day) => {
      const tokH = day.tokens > 0 ? Math.max(5, Math.round((day.tokens / maxDayTok) * 92)) : 2;
      const costH = day.cost_usd > 0 ? Math.max(5, Math.round((day.cost_usd / maxDayCost) * 92)) : 2;
      return `
        <div class="d7-col${appState.selectedDate === day.date ? ' sel' : ''}" data-date="${escHtmlApp(day.date)}">
          <div class="d7-top-num">${day.tokens > 0 ? fmtTokApp(day.tokens) : ''}</div>
          <div class="d7-pair">
            <div class="d7-b-tok" style="height:${tokH}px"></div>
            <div class="d7-b-cost" style="height:${costH}px"></div>
          </div>
        </div>`;
    })
    .join('');
  const d7DatesHtml = daily7d.map((d) => `<span>${escHtmlApp(d.label)}</span>`).join('');

  const hm56 = analytics.heatmap_56d || [];
  const maxHmTok = Math.max(1, ...hm56.map((d) => d.tokens || 0));
  const weeks = [];
  for (let w = 0; w < 8; w++) weeks.push(hm56.slice(w * 7, w * 7 + 7));
  let lastMonth = '';
  const hmMonthsHtml = weeks
    .map((wk) => {
      const m = wk[0]?.month || '';
      if (m && m !== lastMonth) {
        lastMonth = m;
        return `<span>${escHtmlApp(m)}</span>`;
      }
      return '<span></span>';
    })
    .join('');
  const hmColsHtml = weeks
    .map(
      (wk) => `
      <div class="hm-col">
        ${wk
          .map((cell) => {
            const ratio = (cell.tokens || 0) / maxHmTok;
            const lvl = cell.tokens <= 0 ? '' : ratio > 0.72 ? ' l4' : ratio > 0.4 ? ' l3' : ratio > 0.15 ? ' l2' : ' l1';
            const fut = cell.future ? ' fut' : '';
            const sel = appState.selectedDate === cell.date ? ' sel' : '';
            return `<div class="hm-sq${lvl}${fut}${sel}" data-date="${escHtmlApp(cell.date)}"></div>`;
          })
          .join('')}
      </div>`,
    )
    .join('');

  const tokBreakdown = (analytics.token_breakdown || []).map((r) => ({ ...r, val: r.tokens }));
  const tokDonut = renderDonutSvg(tokBreakdown, 96, 11, fmtTokApp(kpi.total_tokens), trApp('总用量', 'Total'));
  const tokLegend = tokBreakdown
    .map(
      (r) => `
      <div class="d-item">
        <div class="d-item-top"><span><span class="sq" style="background:${r.color}"></span>${escHtmlApp(r.label)}</span><strong class="mono">${r.pct}%</strong></div>
        <span class="dim mono" style="padding-left:13px">≈${fmtTokApp(r.tokens)}</span>
      </div>`,
    )
    .join('');

  const timeBreakdown = (analytics.timing_breakdown || []).map((r) => ({ ...r, val: r.sec }));
  const timeDonut = renderDonutSvg(timeBreakdown, 96, 11, fmtDurApp(kpi.total_active_sec), trApp('活跃时长', 'Active'));
  const timeLegend = timeBreakdown
    .map(
      (r) => `
      <div class="d-item">
        <div class="d-item-top"><span><span class="sq" style="background:${r.color}"></span>${escHtmlApp(r.label)}</span><strong class="mono">${r.pct}%</strong></div>
        <span class="dim mono" style="padding-left:13px">${fmtDurApp(r.sec)}</span>
      </div>`,
    )
    .join('');

  const projects = analytics.projects || [];
  const maxProjTok = Math.max(1, ...projects.map((p) => p.tokens || 0));
  const projRankHtml =
    projects
      .slice(0, 8)
      .map(
        (p, idx) => `
      <div class="r-item">
        <div class="r-top"><span class="r-name"><span class="sq" style="background:${RANK_PALETTE[idx % 8]}"></span>${escHtmlApp(p.name)}</span><span class="r-val">×${p.sessions} · ${fmtTokApp(p.tokens)}</span></div>
        <div class="r-bar"><div class="r-fill" style="width:${Math.max(4, Math.round((p.tokens / maxProjTok) * 100))}%;background:${RANK_PALETTE[idx % 8]}"></div></div>
      </div>`,
      )
      .join('') || '<div class="dim">暂无项目记录</div>';

  const skillsRankHtml = renderRankList(analytics.top_skills || [], '暂无技能加载', 2, (v) => `×${v}`);
  const toolsRankHtml = renderRankList(analytics.top_tools || [], '暂无工具调用', 0);
  const progsRankHtml = renderRankList(analytics.top_programs || [], '暂无命令执行', 1);

  const sessions = analytics.sessions || [];
  const wsCounts = {};
  sessions.forEach((s) => {
    const ws = s.workspace || 'default-workspace';
    wsCounts[ws] = (wsCounts[ws] || 0) + 1;
  });
  const wsChipsHtml = [['all', sessions.length], ...Object.entries(wsCounts)]
    .map(
      ([ws, cnt]) =>
        `<button class="btn ${appState.selectedWs === ws ? 'active' : ''}" data-ws="${escHtmlApp(ws)}">${ws === 'all' ? trApp('全部', 'All') : escHtmlApp(ws)} <span class="dim mono">${cnt}</span></button>`,
    )
    .join('');

  const qLower = appState.searchQuery.trim().toLowerCase();
  const filteredSessions = sessions
    .filter((s) => {
      if (appState.selectedDate && s.date_key !== appState.selectedDate) return false;
      if (appState.selectedWs !== 'all' && (s.workspace || 'default-workspace') !== appState.selectedWs) return false;
      if (appState.onlyStarred && !s.starred) return false;
      if (appState.selectedTag && !(s.tags || []).includes(appState.selectedTag)) return false;
      if (qLower) {
        const hay = `${s.title} ${s.workspace} ${s.last_message} ${s.model} ${(s.tags || []).join(' ')} ${s.note || ''}`.toLowerCase();
        if (!hay.includes(qLower)) return false;
      }
      return true;
    })
    .sort((a, b) =>
      appState.sortBy === 'tokens'
        ? (b.total_tokens || 0) - (a.total_tokens || 0)
        : appState.sortBy === 'context'
          ? (b.active_context_tokens || 0) - (a.active_context_tokens || 0)
          : (b.updated_ts || 0) - (a.updated_ts || 0),
    );

  const sessionCardsHtml =
    filteredSessions
      .map((s) => {
        const pct = s.usage_pct_512 || 0;
        return `
          <div class="scard" data-open-session="${escHtmlApp(s.conversation_id)}">
            <div class="scard-hdr">
              <div class="scard-title">${s.is_running ? '<span style="color:var(--green)">● </span>' : ''}${escHtmlApp(s.title)}</div>
              <div style="display:flex;align-items:center;gap:4px;flex-shrink:0">
                <button class="note-ico-btn ${s.starred ? 'starred' : ''}" data-star-cid="${escHtmlApp(s.conversation_id)}" type="button">${s.starred ? '★' : '☆'}</button>
                <button class="note-ico-btn ${s.note || (s.tags || []).length ? 'has-note' : ''}" data-note-cid="${escHtmlApp(s.conversation_id)}" type="button">✎</button>
                <div class="scard-time">${fmtRelTimeApp(s.updated_ts)}<br/>${s.date_key || ''}</div>
              </div>
            </div>
            <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">
              ${renderSourceBadge(s.source)}
              <span class="ws-tag">${escHtmlApp(s.workspace || 'default-workspace')}</span>
              ${(s.tags || []).slice(0, 3).map((tg) => `<span class="note-tag-pill">#${escHtmlApp(tg)}</span>`).join('')}
              ${s.failure_count > 0 ? `<span class="tpill fail">${trApp('重试', 'Retries')} ${s.failure_count}</span>` : ''}
              <button class="scard-cmp-btn ${appState.compareA === s.conversation_id || appState.compareB === s.conversation_id ? 'picked' : ''}" data-pick-cmp="${escHtmlApp(s.conversation_id)}" title="${trApp('选 2 个会话进行 A/B 对比', 'Pick 2 sessions for A/B compare')}">${appState.compareA === s.conversation_id ? 'A ✓' : appState.compareB === s.conversation_id ? 'B ✓' : trApp('对比', 'A/B')}</button>
            </div>
            <div class="scard-mid">
              ${renderMiniRingSvg(pct, fmtTokApp(s.active_context_tokens), `${pct}%`)}
              <div class="scard-stats">
                <div class="scard-stat-row"><span>${trApp('轮次', 'Turns')}</span><strong>${s.turn_count || 0} ${trApp('轮', 't')} ${s.step_count || 0} ${trApp('步', 's')}</strong></div>
                <div class="scard-stat-row"><span>${trApp('Token 总用量', 'Tokens')}</span><strong>${fmtTokApp(s.total_tokens)}</strong></div>
                <div class="scard-stat-row"><span>${trApp('总预估费用', 'Est. Cost')}</span><strong>${fmtCostApp(s.estimated_cost_usd)}</strong></div>
              </div>
            </div>
            <div class="scard-foot">${trApp('最后消息', 'Last')}: ${escHtmlApp(s.last_message || s.title)}</div>
          </div>`;
      })
      .join('') || `<div class="loading" style="grid-column:1/-1;padding:28px">${trApp('当前筛选条件下暂无会话', 'No sessions match current filters')}</div>`;

  const ver = analytics.plugin_meta?.version || '3.1.0';

  return `
    <div class="wrap">
      <header class="topbar">
        <div class="top-left">
          <span class="page-title">${trApp('上下文洞察', 'Context Insights')}</span>
          <span class="tag-pill">${trApp('纯本地只读 · 零账号风险', 'Local Read-Only · Zero Account Risk')}</span>
          ${kpi.running_count > 0 ? `<span class="tag-pill" style="color:var(--green);border-color:rgba(34,197,94,0.4)">● ${kpi.running_count} ${trApp('个会话运行中', 'running')}</span>` : ''}
          ${appState.selectedDate ? `<button class="btn active" id="btnClrDate">${trApp('日期筛选', 'Date')}: ${escHtmlApp(appState.selectedDate)} ×</button>` : ''}
        </div>
        <div class="top-left">
          <div class="seg-group">
            ${[['today', trApp('今天', '24h')], ['7d', trApp('近 7 天', '7d')], ['30d', trApp('近 30 天', '30d')], ['all', trApp('全部', 'All')]]
              .map(([k, lbl]) => `<button class="seg-btn ${appState.range === k ? 'active' : ''}" data-range="${k}">${lbl}</button>`)
              .join('')}
          </div>
          <button class="btn" id="btnOpenCompare" title="${trApp('对比两个会话的耗时、缓存与费用', 'Compare two sessions side-by-side')}">⇄ ${trApp('会话对比', 'Compare')}</button>
          <button class="btn" id="btnOpenReport" title="${trApp('导出当前周期的复盘报告 (Markdown)', 'Export Period Review Report (Markdown)')}">↓ ${trApp('周报', 'Report')}</button>
          <button class="btn" id="btnRefreshGlobal">${appState.loadingRange ? trApp('同步中…', 'Syncing…') : trApp('↻ 刷新', '↻ Refresh')}</button>
          <button class="btn cmdk-pill" id="btnAppCmdk" title="${trApp('极速命令面板 (⌘K / Ctrl+K)', 'Command Palette (⌘K / Ctrl+K)')}">⌘K</button>
          <div class="app-prefs-anchor">
            <button class="btn ${appState.prefsOpen ? 'active' : ''}" id="btnAppPrefs" title="${trApp('偏好设置（主题 / 语言 / 币种）', 'Preferences (Theme / Language / Currency)')}">⚙</button>
            ${
              appState.prefsOpen
                ? `<div class="app-prefs-pop" id="appPrefsMenu">
              <div class="app-prefs-row"><span>${trApp('主题', 'Theme')}</span><div class="seg-group">
                <button class="seg-btn ${!appState.themePref || appState.themePref === 'auto' ? 'active' : ''}" data-apref-theme="auto">${trApp('跟随', 'Auto')}</button>
                <button class="seg-btn ${appState.themePref === 'dark' ? 'active' : ''}" data-apref-theme="dark">${trApp('深色', 'Dark')}</button>
                <button class="seg-btn ${appState.themePref === 'light' ? 'active' : ''}" data-apref-theme="light">${trApp('浅色', 'Light')}</button>
              </div></div>
              <div class="app-prefs-row"><span>${trApp('语言', 'Language')}</span><div class="seg-group">
                <button class="seg-btn ${getAppLang() === 'zh' ? 'active' : ''}" data-apref-lang="zh">中文</button>
                <button class="seg-btn ${getAppLang() === 'en' ? 'active' : ''}" data-apref-lang="en">EN</button>
              </div></div>
              <div class="app-prefs-row"><span>${trApp('币种', 'Currency')}</span><div class="seg-group">
                <button class="seg-btn ${appState.ccy !== 'CNY' ? 'active' : ''}" data-apref-ccy="USD">$ USD</button>
                <button class="seg-btn ${appState.ccy === 'CNY' ? 'active' : ''}" data-apref-ccy="CNY">¥ CNY</button>
              </div></div>
            </div>`
                : ''
            }
          </div>
          <button class="btn ${appState.upd?.has_update ? 'has-upd' : ''}" id="btnOpenUpdate">${appState.upd?.has_update ? `v${escHtmlApp(ver)} → v${escHtmlApp(appState.upd.latest_version)}` : `v${escHtmlApp(ver)} · ${trApp('更新', 'Update')}`}</button>
        </div>
      </header>

      <section class="overview-row1">
        ${renderKpiSection(analytics)}
        <div class="card">
          <div class="card-hdr"><span>${trApp('近 7 天用量', '7-Day Usage')}</span><span class="card-sub">${trApp('点击柱子按日筛选', 'Click bar to filter by day')}</span></div>
          <div class="d7-wrap">
            <div class="d7-bars">${d7BarsHtml}</div>
            <div class="d7-dates">${d7DatesHtml}</div>
            <div class="d7-legend">
              <span><span class="sq" style="background:#2563eb"></span>Token</span>
              <span><span class="sq" style="background:#22c55e"></span>${trApp('参考费用', 'Est. Cost')}</span>
            </div>
          </div>
        </div>
        <div class="card">
          <div class="card-hdr"><span>${trApp('活跃度', 'Activity')}</span><span class="card-sub">${trApp('按星期排布 · 近 8 周', '8-Week Heatmap')}</span></div>
          <div class="hm-box">
            <div class="hm-months"><span></span>${hmMonthsHtml}</div>
            <div class="hm-body">
              <div class="hm-wdays"><span>星期一</span><span></span><span>星期三</span><span></span><span>星期五</span><span></span><span></span></div>
              <div class="hm-cols">${hmColsHtml}</div>
            </div>
            <div style="display:flex;justify-content:flex-end;align-items:center;gap:4px;font-size:10px;color:var(--dim)">
              <span>少</span>
              <span class="sq" style="background:rgba(148,163,184,0.12);margin:0"></span>
              <span class="sq" style="background:rgba(59,130,246,0.32);margin:0"></span>
              <span class="sq" style="background:rgba(59,130,246,0.62);margin:0"></span>
              <span class="sq" style="background:#3b82f6;margin:0"></span>
              <span>多</span>
            </div>
          </div>
        </div>
      </section>

      ${renderSourceAndNotesBar(analytics)}
      ${renderSavingsAndBudgetStrip(analytics)}

      <section class="overview-row2">
        <div class="card">
          <div class="card-hdr"><span>${trApp('Token 统计', 'Token Breakdown')}</span><span class="card-sub">${trApp('缓存命中', 'Cache Hit')} ${fmtPctApp(kpi.avg_cache_hit_rate)}</span></div>
          <div class="donut-layout">${tokDonut}<div class="donut-items">${tokLegend}</div></div>
        </div>
        <div class="card">
          <div class="card-hdr"><span>${trApp('耗时统计', 'Timing Breakdown')}</span><span class="card-sub">${trApp('输出速度', 'Speed')} ${kpi.avg_tps || 0} tok/s</span></div>
          <div class="donut-layout">${timeDonut}<div class="donut-items">${timeLegend}</div></div>
        </div>
      </section>

      <section class="overview-row3">
        <div class="card"><div class="card-hdr"><span>${trApp('项目分布', 'Workspaces')}</span><span class="card-sub">${projects.length} ${trApp('个项目', 'projects')}</span></div><div class="r-list">${projRankHtml}</div></div>
        <div class="card"><div class="card-hdr"><span>${trApp('技能加载', 'Skills Loaded')}</span><span class="card-sub">${(analytics.top_skills || []).length} ${trApp('个技能', 'skills')}</span></div><div class="r-list">${skillsRankHtml}</div></div>
        <div class="card"><div class="card-hdr"><span>${trApp('工具调用', 'Top Tools')}</span><span class="card-sub">${(analytics.top_tools || []).length} ${trApp('类工具', 'tools')}</span></div><div class="r-list">${toolsRankHtml}</div></div>
        <div class="card"><div class="card-hdr"><span>${trApp('命令执行', 'Top Commands')}</span><span class="card-sub">${(analytics.top_programs || []).length} ${trApp('类程序', 'programs')}</span></div><div class="r-list">${progsRankHtml}</div></div>
      </section>

      ${renderEfficiencyGrid(analytics)}
      ${renderCrossSearchCard()}

      <section class="filter-strip">
        <strong style="font-size:13px">${trApp('会话', 'Sessions')} <span class="muted mono">${filteredSessions.length}</span></strong>
        <input id="globalSearch" class="search-box" type="search" value="${escHtmlApp(appState.searchQuery)}" placeholder="${trApp('搜索标题 / 工作区 / 标签 / 批注…', 'Filter title, workspace, tags or note…')}" />
        <div class="seg-group" style="margin-left:auto">
          ${[['recent', trApp('最近更新', 'Recent')], ['tokens', trApp('Token 总用量', 'Tokens')], ['context', trApp('当前上下文', 'Context')]]
            .map(([k, lbl]) => `<button class="seg-btn ${appState.sortBy === k ? 'active' : ''}" data-sort="${k}">${lbl}</button>`)
            .join('')}
        </div>
      </section>

      <div class="ws-chips">${wsChipsHtml}</div>
      <section class="cards-wall">${sessionCardsHtml}</section>
    </div>`;
}
