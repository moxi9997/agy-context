// Cache Savings Highlight + Configurable Period Budget Guard (Global Dashboard)
const BUDGET_STORAGE_KEY = 'agy_ctx_budget_cfg';
const DEFAULT_BUDGET_CFG = {
  enabled: true,
  today: 10,
  '7d': 50,
  '30d': 200,
};

function loadBudgetCfg() {
  try {
    const raw = localStorage.getItem(BUDGET_STORAGE_KEY);
    if (raw) return { ...DEFAULT_BUDGET_CFG, ...JSON.parse(raw) };
  } catch {}
  return { ...DEFAULT_BUDGET_CFG };
}

function saveBudgetCfg(cfg) {
  try { localStorage.setItem(BUDGET_STORAGE_KEY, JSON.stringify(cfg)); } catch {}
}

function renderSavingsAndBudgetStrip(analytics) {
  const k = analytics?.kpi || {};
  const costUsd = Number(k.estimated_cost_usd || 0);
  const savedUsd = Number(k.estimated_cache_savings_usd || 0);
  const savedPct = Number(k.cache_savings_pct || 0);
  const uncachedUsd = costUsd + savedUsd;
  const range = analytics?.range || '7d';
  const cfg = C.budgetCfg || loadBudgetCfg();
  C.budgetCfg = cfg;

  const limitUsd = range === 'today' ? Number(cfg.today || 0)
    : (range === '7d' ? Number(cfg['7d'] || 0)
      : (range === '30d' ? Number(cfg['30d'] || 0) : 0));

  const hasBudget = Boolean(cfg.enabled && limitUsd > 0);
  const ratio = hasBudget ? (costUsd / limitUsd) : 0;
  const pct = hasBudget ? Math.round(ratio * 1000) / 10 : 0;
  const barW = Math.min(100, Math.max(0, pct));
  const tone = pct >= 100 ? 'danger' : (pct >= 75 ? 'warn' : 'ok');
  const rangeLbl = range === 'today' ? trApp('今日预算', 'Daily Budget')
    : (range === '7d' ? trApp('近 7 天预算', '7-Day Budget')
      : (range === '30d' ? trApp('近 30 天预算', '30-Day Budget') : trApp('全量不限预算', 'All-Time (No Cap)')));

  const editorHtml = C.budgetEditOpen ? `
    <div class="budget-editor">
      <label class="budget-fld"><span>${trApp('启用', 'On')}</span><input type="checkbox" id="chkBudgetOn" ${cfg.enabled ? 'checked' : ''} /></label>
      <label class="budget-fld"><span>${trApp('日 ($)', '24h ($)')}</span><input type="number" min="0" step="1" id="inpBudToday" value="${cfg.today}" /></label>
      <label class="budget-fld"><span>${trApp('7天 ($)', '7d ($)')}</span><input type="number" min="0" step="5" id="inpBud7d" value="${cfg['7d']}" /></label>
      <label class="budget-fld"><span>${trApp('30天 ($)', '30d ($)')}</span><input type="number" min="0" step="10" id="inpBud30d" value="${cfg['30d']}" /></label>
      <button class="btn active" id="btnSaveBudget">${trApp('保存', 'Save')}</button>
    </div>` : '';

  const burn = analytics?.burn_rate || null;
  const burnPill = burn && burn.sessions_count > 0
    ? `<span class="ws-tag mono" style="font-size:10px;color:${burn.level === 'danger' ? 'var(--red)' : (burn.level === 'warn' ? 'var(--amber)' : 'var(--cyan)')}">${burn.window_hours}h ${trApp('燃尽', 'Burn')} ${fmtCostApp(burn.usd_per_hour)}/h</span>`
    : '';

  return `
    <section class="sav-bud-grid">
      <div class="card sav-card">
        <div class="card-hdr">
          <span>${trApp('缓存命中节省估算', 'Estimated Cache Savings')}</span>
          <span class="sav-badge">${savedPct > 0 ? `${trApp('省', 'Saved')} ${savedPct}%` : '—'}</span>
        </div>
        <div class="sav-main">
          <span class="sav-val mono">${fmtCostApp(savedUsd)}</span>
          <span class="sav-sub">${trApp('对比无缓存原价', 'vs uncached')} <strong class="mono">${fmtCostApp(uncachedUsd)}</strong> · ${trApp('实付估算', 'est. net')} <strong class="mono">${fmtCostApp(costUsd)}</strong></span>
        </div>
      </div>

      <div class="card bud-card ${hasBudget ? tone : ''}">
        <div class="card-hdr">
          <span style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">${rangeLbl}${burnPill}</span>
          <div style="display:flex;align-items:center;gap:6px">
            ${hasBudget ? `<span class="mono" style="font-size:11px;font-weight:700;color:${tone === 'danger' ? 'var(--red)' : (tone === 'warn' ? 'var(--amber)' : 'var(--green)')}">${pct}%</span>` : ''}
            <button class="btn" id="btnToggleBudgetEdit" style="padding:2px 8px;font-size:10.5px">${C.budgetEditOpen ? trApp('收起', 'Close') : trApp('设置预算', 'Budget')}</button>
          </div>
        </div>
        ${hasBudget ? `
          <div class="bud-bar-track"><div class="bud-bar-fill ${tone}" style="width:${barW}%"></div></div>
          <div class="bud-meta mono">
            <span>${trApp('已消耗', 'Used')} ${fmtCostApp(costUsd)} / ${fmtCostApp(limitUsd)}</span>
            <span>${pct >= 100 ? trApp(`超出 ${fmtCostApp(costUsd - limitUsd)}`, `Over by ${fmtCostApp(costUsd - limitUsd)}`) : trApp(`剩余 ${fmtCostApp(Math.max(0, limitUsd - costUsd))}`, `${fmtCostApp(Math.max(0, limitUsd - costUsd))} left`)}</span>
          </div>
        ` : `<div class="muted" style="font-size:11.5px">${range === 'all' ? trApp('切换到「今天 / 近 7 天 / 近 30 天」查看对应周期预算进度。', 'Switch to 24h / 7d / 30d to track period budget.') : trApp('预算守护未开启，点击「设置预算」配置费用上限。', 'Budget guard disabled. Click Budget to configure caps.')}</div>`}
        ${editorHtml}
      </div>
    </section>`;
}
