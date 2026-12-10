// Command Palette (⌘K / Ctrl+K) for AGY Context Global Insights Dashboard
function buildAppPaletteItems(rawQ) {
  const q = String(rawQ || '').trim().toLowerCase();
  const items = [
    { group: trApp('视图与操作', 'Actions'), title: trApp('打开会话 A/B 对比', 'Open Session A/B Compare'), badge: '⇄', kw: 'compare ab 对比', run: () => {
      const ss = C.analytics?.sessions || [];
      if (!C.compareA && ss[0]) C.compareA = ss[0].conversation_id;
      if (!C.compareB && ss[1]) C.compareB = ss[1].conversation_id;
      C.compareOpen = true;
      if (C.compareA && C.compareB) runCompareApp(C.compareA, C.compareB); else Ie();
    }},
    { group: trApp('视图与操作', 'Actions'), title: trApp('导出周期复盘报告 (Markdown)', 'Export Period Review Report'), badge: '↓', kw: 'report export markdown 周报 报告', run: () => { C.reportModalOpen = true; C.reportCopied = false; Ie(); }},
    { group: trApp('视图与操作', 'Actions'), title: trApp('设置周期费用预算线', 'Configure Period Budget Cap'), badge: '$', kw: 'budget cost 预算', run: () => { C.activeSessionId = ''; C.compareOpen = false; C.budgetEditOpen = true; Ie(); }},
    { group: trApp('时间窗口', 'Time Range'), title: trApp('切换时间范围：今天 (24h)', 'Range: Today (24h)'), badge: '24h', kw: 'today 24h 今天', run: () => vz('today') },
    { group: trApp('时间窗口', 'Time Range'), title: trApp('切换时间范围：近 7 天', 'Range: Last 7 Days'), badge: '7d', kw: '7d week 7天 周', run: () => vz('7d') },
    { group: trApp('时间窗口', 'Time Range'), title: trApp('切换时间范围：近 30 天', 'Range: Last 30 Days'), badge: '30d', kw: '30d month 30天 月', run: () => vz('30d') },
    { group: trApp('时间窗口', 'Time Range'), title: trApp('切换时间范围：全部历史', 'Range: All Time'), badge: 'All', kw: 'all 全部', run: () => vz('all') },
    { group: trApp('偏好设置', 'Preferences'), title: trApp('切换主题（跟随 / 深色 / 浅色）', 'Cycle Theme (Auto / Dark / Light)'), badge: '◐', kw: 'theme dark light 主题 深色 浅色', run: () => {
      const cur = C.themePref || 'auto';
      C.themePref = cur === 'auto' ? 'dark' : (cur === 'dark' ? 'light' : 'auto');
      applyAppThemePref(); Ie();
    }},
    { group: trApp('偏好设置', 'Preferences'), title: trApp('切换界面语言 (中文 / English)', 'Toggle Language (中文 / English)'), badge: getAppLang() === 'en' ? '中' : 'EN', kw: 'language english chinese 语言', run: () => { toggleAppLang(); Ie(); }},
    { group: trApp('偏好设置', 'Preferences'), title: trApp('切换费用币种 ($ USD / ¥ CNY)', 'Toggle Currency ($ / ¥)'), badge: C.ccy === 'CNY' ? '¥' : '$', kw: 'currency usd cny 币种', run: () => { C.ccy = C.ccy === 'CNY' ? 'USD' : 'CNY'; Ie(); }},
  ];
  for (const s of (C.analytics?.sessions || []).slice(0, 15)) {
    items.push({
      group: trApp('进入会话复盘', 'Inspect Session'),
      title: `${s.is_running ? '● ' : '○ '}${s.title}`,
      sub: `${s.workspace || 'default'} · ${ve(s.total_tokens)} · ${uo(s.cache_hit_rate)}`,
      badge: fmtCostApp(s.estimated_cost_usd),
      kw: `session ${s.title} ${s.workspace} ${s.model}`,
      run: () => { C.compareOpen = false; _z(s.conversation_id); },
    });
  }
  if (!q) return items.slice(0, 14);
  const toks = q.split(/\s+/).filter(Boolean);
  return items.filter((it) => {
    const hay = `${it.group} ${it.title} ${it.sub || ''} ${it.badge || ''} ${it.kw || ''}`.toLowerCase();
    return toks.every((tk) => hay.includes(tk));
  }).slice(0, 14);
}

function renderAppPaletteModal() {
  if (!C.cmdkOpen) return '';
  const items = buildAppPaletteItems(C.cmdkQuery || '');
  const idx = Math.max(0, Math.min(items.length - 1, C.cmdkIdx || 0));
  C.cmdkIdx = idx;
  C._cmdkItems = items;
  let lastG = '';
  const listHtml = items.length ? items.map((it, i) => {
    const gh = it.group !== lastG ? `<div class="cmdk-grp">${K(it.group)}</div>` : '';
    lastG = it.group;
    return `${gh}<div class="cmdk-item ${i === idx ? 'active' : ''}" data-acmdk="${i}">
      <div style="min-width:0;flex:1"><div style="font-size:12px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${K(it.title)}</div>${it.sub ? `<div class="dim mono" style="font-size:10.5px">${K(it.sub)}</div>` : ''}</div>
      ${it.badge ? `<span class="ws-tag">${K(it.badge)}</span>` : ''}
    </div>`;
  }).join('') : `<div class="dim" style="padding:18px;text-align:center">${trApp('无匹配项', 'No matches')}</div>`;

  return `
    <div id="appCmdkBg" class="cmdk-backdrop">
      <div class="cmdk-box">
        <div class="cmdk-top">
          <span style="color:var(--cyan);font-weight:700">⌘</span>
          <input id="appCmdkIn" class="cmdk-input" type="text" value="${K(C.cmdkQuery || '')}" placeholder="${trApp('输入命令、时间范围或会话名称…', 'Type a command, range, or session name…')}" />
          <span class="ws-tag">Esc</span>
        </div>
        <div class="cmdk-list">${listHtml}</div>
      </div>
    </div>`;
}
