// Command Palette (⌘K / Ctrl+K) for AGY Context Global Insights Dashboard
const APP_CMDK_RECENT_KEY = 'agy_insights_recent_cmdk';

function getAppRecentCmdk() {
  try {
    const arr = JSON.parse(localStorage.getItem(APP_CMDK_RECENT_KEY) || '[]');
    return Array.isArray(arr) ? arr.slice(0, 3) : [];
  } catch (_) {
    return [];
  }
}

function rememberAppCmdk(id) {
  if (!id) return;
  const next = [id, ...getAppRecentCmdk().filter((x) => x !== id)].slice(0, 3);
  try { localStorage.setItem(APP_CMDK_RECENT_KEY, JSON.stringify(next)); } catch (_) {}
}

function hlAppCmdk(text, rawQ) {
  const raw = String(text ?? '');
  const q = String(rawQ || '').trim();
  if (!q) return K(raw);
  const toks = q.split(/\s+/).filter(Boolean).slice(0, 5);
  if (!toks.length) return K(raw);
  try {
    const re = new RegExp(`(${toks.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'gi');
    let out = '';
    let last = 0;
    for (const m of raw.matchAll(re)) {
      const idx = m.index ?? 0;
      if (idx > last) out += K(raw.slice(last, idx));
      out += `<mark>${K(m[0])}</mark>`;
      last = idx + m[0].length;
    }
    if (last < raw.length) out += K(raw.slice(last));
    return out || K(raw);
  } catch (_) {
    return K(raw);
  }
}

function buildAppPaletteItems(rawQ) {
  const q = String(rawQ || '').trim().toLowerCase();
  const items = [
    { id: 'act:compare', group: trApp('视图与操作', 'Actions'), title: trApp('打开会话 A/B 对比', 'Open Session A/B Compare'), badge: '⇄', kw: 'compare ab 对比', run: () => {
      const ss = C.analytics?.sessions || [];
      if (!C.compareA && ss[0]) C.compareA = ss[0].conversation_id;
      if (!C.compareB && ss[1]) C.compareB = ss[1].conversation_id;
      C.compareOpen = true;
      if (C.compareA && C.compareB) runCompareApp(C.compareA, C.compareB); else Ie();
    }},
    { id: 'act:report', group: trApp('视图与操作', 'Actions'), title: trApp('导出周期复盘报告 (Markdown)', 'Export Period Review Report'), badge: '↓', kw: 'report export markdown 周报 报告', run: () => { C.reportModalOpen = true; C.reportCopied = false; Ie(); }},
    { id: 'act:budget', group: trApp('视图与操作', 'Actions'), title: trApp('设置周期费用预算线', 'Configure Period Budget Cap'), badge: '$', kw: 'budget cost 预算', run: () => { C.activeSessionId = ''; C.compareOpen = false; C.budgetEditOpen = true; Ie(); }},
    { id: 'range:today', group: trApp('时间窗口', 'Time Range'), title: trApp('切换时间范围：今天 (24h)', 'Range: Today (24h)'), badge: '24h', kw: 'today 24h 今天', run: () => vz('today') },
    { id: 'range:7d', group: trApp('时间窗口', 'Time Range'), title: trApp('切换时间范围：近 7 天', 'Range: Last 7 Days'), badge: '7d', kw: '7d week 7天 周', run: () => vz('7d') },
    { id: 'range:30d', group: trApp('时间窗口', 'Time Range'), title: trApp('切换时间范围：近 30 天', 'Range: Last 30 Days'), badge: '30d', kw: '30d month 30天 月', run: () => vz('30d') },
    { id: 'range:all', group: trApp('时间窗口', 'Time Range'), title: trApp('切换时间范围：全部历史', 'Range: All Time'), badge: 'All', kw: 'all 全部', run: () => vz('all') },
    { id: 'pref:theme', group: trApp('偏好设置', 'Preferences'), title: trApp('切换主题（跟随 / 深色 / 浅色）', 'Cycle Theme (Auto / Dark / Light)'), badge: '◐', kw: 'theme dark light 主题 深色 浅色', run: () => {
      const cur = C.themePref || 'auto';
      C.themePref = cur === 'auto' ? 'dark' : (cur === 'dark' ? 'light' : 'auto');
      applyAppThemePref(); Ie();
    }},
    { id: 'pref:lang', group: trApp('偏好设置', 'Preferences'), title: trApp('切换界面语言 (中文 / English)', 'Toggle Language (中文 / English)'), badge: getAppLang() === 'en' ? '中' : 'EN', kw: 'language english chinese 语言', run: () => { toggleAppLang(); Ie(); }},
    { id: 'pref:ccy', group: trApp('偏好设置', 'Preferences'), title: trApp('切换费用币种 ($ USD / ¥ CNY)', 'Toggle Currency ($ / ¥)'), badge: C.ccy === 'CNY' ? '¥' : '$', kw: 'currency usd cny 币种', run: () => { C.ccy = C.ccy === 'CNY' ? 'USD' : 'CNY'; Ie(); }},
  ];
  for (const s of (C.analytics?.sessions || []).slice(0, 15)) {
    items.push({
      id: `sess:${s.conversation_id}`,
      group: trApp('进入会话复盘', 'Inspect Session'),
      title: `${s.is_running ? '● ' : '○ '}${s.title}`,
      sub: `${s.workspace || 'default'} · ${ve(s.total_tokens)} · ${uo(s.cache_hit_rate)}`,
      badge: fmtCostApp(s.estimated_cost_usd),
      kw: `session ${s.title} ${s.workspace} ${s.model}`,
      run: () => { C.compareOpen = false; _z(s.conversation_id); },
    });
  }
  if (!q) {
    const recIds = getAppRecentCmdk();
    const byId = new Map(items.filter((x) => x.id).map((x) => [x.id, x]));
    const recItems = [];
    for (const rid of recIds) {
      const hit = byId.get(rid);
      if (hit) recItems.push({ ...hit, group: trApp('最近使用', 'Recent') });
    }
    const recSet = new Set(recItems.map((x) => x.id));
    return [...recItems, ...items.filter((x) => !recSet.has(x.id))].slice(0, 14);
  }
  const toks = q.split(/\s+/).filter(Boolean);
  return items.filter((it) => {
    const hay = `${it.group} ${it.title} ${it.sub || ''} ${it.badge || ''} ${it.kw || ''}`.toLowerCase();
    return toks.every((tk) => hay.includes(tk));
  }).slice(0, 14);
}

function buildAppPaletteListHtml(items, activeIdx, rawQ) {
  if (!items.length) {
    return `<div class="dim" style="padding:18px;text-align:center">${trApp('无匹配项', 'No matches')}</div>`;
  }
  let lastG = '';
  return items.map((it, i) => {
    const gh = it.group !== lastG ? `<div class="cmdk-grp">${K(it.group)}</div>` : '';
    lastG = it.group;
    return `${gh}<div class="cmdk-item ${i === activeIdx ? 'active' : ''}" data-acmdk="${i}">
      <div style="min-width:0;flex:1"><div class="cmdk-item-t">${hlAppCmdk(it.title, rawQ)}</div>${it.sub ? `<div class="dim mono cmdk-item-s">${hlAppCmdk(it.sub, rawQ)}</div>` : ''}</div>
      ${it.badge ? `<span class="ws-tag">${hlAppCmdk(it.badge, rawQ)}</span>` : ''}
    </div>`;
  }).join('');
}

function renderAppPaletteModal() {
  if (!C.cmdkOpen) return '';
  const items = buildAppPaletteItems(C.cmdkQuery || '');
  const idx = Math.max(0, Math.min(items.length - 1, C.cmdkIdx || 0));
  C.cmdkIdx = idx;
  C._cmdkItems = items;
  const listHtml = buildAppPaletteListHtml(items, idx, C.cmdkQuery || '');

  return `
    <div id="appCmdkBg" class="cmdk-backdrop">
      <div class="cmdk-box">
        <div class="cmdk-top">
          <span style="color:var(--cyan);font-weight:700">⌘</span>
          <input id="appCmdkIn" class="cmdk-input" type="text" value="${K(C.cmdkQuery || '')}" placeholder="${trApp('输入命令、时间范围或会话名称…', 'Type a command, range, or session name…')}" />
          <span class="ws-tag">Esc</span>
        </div>
        <div id="appCmdkList" class="cmdk-list">${listHtml}</div>
        <div class="cmdk-foot">
          <span>↑ ↓ ${trApp('选择', 'Navigate')}</span>
          <span>Tab ${trApp('跳组', 'Group')}</span>
          <span>↵ ${trApp('执行', 'Run')}</span>
          <span>Esc ${trApp('关闭', 'Close')}</span>
        </div>
      </div>
    </div>`;
}

function bindAppPaletteEvents() {
  const bg = document.getElementById('appCmdkBg');
  const inp = document.getElementById('appCmdkIn');
  const listEl = document.getElementById('appCmdkList');
  if (!bg || !inp || !listEl) return;

  function syncActive() {
    const rows = listEl.querySelectorAll('.cmdk-item');
    rows.forEach((el, j) => el.classList.toggle('active', j === C.cmdkIdx));
    rows[C.cmdkIdx]?.scrollIntoView({ block: 'nearest' });
  }
  function runIdx(i) {
    const it = (C._cmdkItems || [])[i];
    if (it?.id) rememberAppCmdk(it.id);
    C.cmdkOpen = false;
    Ie();
    it?.run?.();
  }
  function attachRowClicks() {
    listEl.querySelectorAll('[data-acmdk]').forEach((el) => {
      el.addEventListener('mouseenter', () => {
        C.cmdkIdx = Number(el.dataset.acmdk);
        listEl.querySelectorAll('.cmdk-item').forEach((r, j) => r.classList.toggle('active', j === C.cmdkIdx));
      });
      el.addEventListener('click', () => runIdx(Number(el.dataset.acmdk)));
    });
  }
  function refreshListInPlace() {
    const items = buildAppPaletteItems(C.cmdkQuery || '');
    C._cmdkItems = items;
    C.cmdkIdx = Math.max(0, Math.min(items.length - 1, C.cmdkIdx || 0));
    listEl.innerHTML = buildAppPaletteListHtml(items, C.cmdkIdx, C.cmdkQuery || '');
    attachRowClicks();
  }

  bg.addEventListener('click', (a) => { if (a.target === bg) { C.cmdkOpen = false; Ie(); } });
  attachRowClicks();
  inp.focus();
  inp.setSelectionRange(inp.value.length, inp.value.length);
  inp.addEventListener('input', () => {
    C.cmdkQuery = inp.value;
    C.cmdkIdx = 0;
    refreshListInPlace();
  });
  inp.addEventListener('keydown', (ev) => {
    const list = C._cmdkItems || [];
    if (ev.key === 'ArrowDown') {
      ev.preventDefault();
      if (list.length) { C.cmdkIdx = (C.cmdkIdx + 1) % list.length; syncActive(); }
    } else if (ev.key === 'ArrowUp') {
      ev.preventDefault();
      if (list.length) { C.cmdkIdx = (C.cmdkIdx - 1 + list.length) % list.length; syncActive(); }
    } else if (ev.key === 'Tab') {
      ev.preventDefault();
      if (list.length) {
        const curG = list[C.cmdkIdx]?.group;
        for (let step = 1; step <= list.length; step++) {
          const next = (C.cmdkIdx + step) % list.length;
          if (list[next].group !== curG) { C.cmdkIdx = next; syncActive(); break; }
        }
      }
    } else if (ev.key === 'Enter') {
      ev.preventDefault();
      runIdx(C.cmdkIdx);
    }
  });
}
