/**
 * AGY Context — Global Insights Formatting & SVG Chart Primitives.
 * Pure client-side helpers for escaping, token/cost/duration formatting,
 * donut rings, mini progress rings, and stacked context timelines.
 */

const CTX_CAT_DEF = [
  { key: 'system', label: '系统提示与注入', color: '#6366f1' },
  { key: 'tool_def', label: '工具调用与参数', color: '#f59e0b' },
  { key: 'user', label: '用户消息', color: '#22c55e' },
  { key: 'skill', label: '技能注入', color: '#a855f7' },
  { key: 'assistant', label: '助手消息与思考', color: '#38bdf8' },
  { key: 'tool_result', label: '工具结果', color: '#14b8a6' },
];

const CAT_TINTS = {
  system: { bg: 'rgba(99,102,241,0.11)', bd: 'rgba(99,102,241,0.34)' },
  tool_def: { bg: 'rgba(245,158,11,0.10)', bd: 'rgba(245,158,11,0.34)' },
  user: { bg: 'rgba(34,197,94,0.10)', bd: 'rgba(34,197,94,0.34)' },
  skill: { bg: 'rgba(168,85,247,0.10)', bd: 'rgba(168,85,247,0.34)' },
  assistant: { bg: 'rgba(56,189,248,0.10)', bd: 'rgba(56,189,248,0.34)' },
  tool_result: { bg: 'rgba(20,184,166,0.10)', bd: 'rgba(20,184,166,0.34)' },
};

function escHtmlApp(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fmtTokApp(val) {
  const n = Number(val || 0);
  if (Math.abs(n) >= 1e6) return `${(n / 1e6).toFixed(1)}M`;
  if (Math.abs(n) >= 1e3) return `${(n / 1e3).toFixed(1)}K`;
  return String(Math.round(n));
}

function fmtPctApp(rate) {
  return `${(Number(rate || 0) * 100).toFixed(2)}%`;
}

function fmtDurApp(sec) {
  if (sec == null || Number.isNaN(sec)) return '—';
  const s = Number(sec);
  if (s <= 0) return '—';
  if (s < 1) return `${Math.round(s * 1e3)} ms`;
  if (s < 60) return `${s.toFixed(2)} s`;
  const m = Math.floor(s / 60);
  const rem = Math.round(s % 60);
  return m < 60 ? `${m}m${rem > 0 ? `${rem}s` : ''}` : `${Math.floor(m / 60)}h${m % 60}m`;
}

function fmtTimeApp(tsSec) {
  if (!tsSec) return '';
  const d = new Date(tsSec * 1e3);
  const p = (n) => String(n).padStart(2, '0');
  return `${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

function fmtDateTimeApp(tsMs) {
  if (!tsMs) return '';
  const d = new Date(tsMs);
  const p = (n, w = 2) => String(n).padStart(w, '0');
  return `${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}.${p(d.getMilliseconds(), 3)}`;
}

function fmtRelTimeApp(tsSec) {
  if (!tsSec) return '';
  const diff = Math.max(0, Math.floor(Date.now() / 1e3 - tsSec));
  if (diff < 60) return trApp('刚刚', 'Just now');
  if (diff < 3600) return `${Math.floor(diff / 60)} ${trApp('分钟前', 'm ago')}`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} ${trApp('小时前', 'h ago')}`;
  return `${Math.floor(diff / 86400)} ${trApp('天前', 'd ago')}`;
}

function fmtCostApp(usd) {
  const v = Number(usd || 0);
  return appState.ccy === 'CNY' ? `¥${(v * 7.2).toFixed(2)}` : `$${v.toFixed(2)}`;
}

function renderMiniMdApp(txt, query = '') {
  let s = escHtmlApp(String(txt || ''));
  s = s
    .replace(/```[^\n]*\n([\s\S]*?)```/g, (_, code) => `<pre><code>${code}</code></pre>`)
    .replace(/^###\s+(.+)$/gm, '<h4>$1</h4>')
    .replace(/^##\s+(.+)$/gm, '<h3>$1</h3>')
    .replace(/`([^`\n]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\n/g, '<br>');
  if (query && query.trim()) {
    try {
      const re = new RegExp(`(${query.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi');
      s = s.replace(/(>[^<]*<)/g, (seg) => seg.replace(re, '<mark>$1</mark>'));
    } catch {
      // ignore invalid highlight regex
    }
  }
  return s;
}

function renderDonutSvg(items, size = 96, strokeWidth = 11, centerBig = '', centerSmall = '') {
  const r = (size - strokeWidth) / 2;
  const circ = 2 * Math.PI * r;
  let offset = 0;
  const total = Math.max(1e-4, items.reduce((acc, it) => acc + (Number(it.val) || 0), 0));
  const arcs = items
    .map((it) => {
      const seg = Math.max(0, (Number(it.val) || 0) / total) * circ;
      const dash = `${seg.toFixed(2)} ${(circ - seg).toFixed(2)}`;
      const curOff = -offset;
      offset += seg;
      if (seg <= 0.2) return '';
      return `<circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${it.color}" stroke-width="${strokeWidth}" stroke-dasharray="${dash}" stroke-dashoffset="${curOff.toFixed(2)}" transform="rotate(-90 ${size / 2} ${size / 2})" />`;
    })
    .join('');

  return `
    <div class="donut-svg-wrap" style="width:${size}px;height:${size}px;flex:0 0 ${size}px">
      <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
        <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="rgba(148,163,184,0.14)" stroke-width="${strokeWidth}" />
        ${arcs}
      </svg>
      <div class="donut-center">
        <div class="big">${escHtmlApp(centerBig)}</div>
        ${centerSmall ? `<div class="sm">${escHtmlApp(centerSmall)}</div>` : ''}
      </div>
    </div>`;
}

function renderMiniRingSvg(pct, line1, line2) {
  const circ = 2 * Math.PI * 25.5;
  const clamped = Math.max(0, Math.min(100, pct || 0));
  const dash = (clamped / 100) * circ;
  const color = clamped >= 80 ? '#ef4444' : clamped >= 55 ? '#eab308' : '#38bdf8';
  return `
    <div class="mini-ring">
      <svg width="56" height="56" viewBox="0 0 56 56">
        <circle cx="28" cy="28" r="25.5" fill="none" stroke="rgba(148,163,184,0.15)" stroke-width="5" />
        <circle cx="28" cy="28" r="25.5" fill="none" stroke="${color}" stroke-width="5" stroke-linecap="round"
          stroke-dasharray="${dash.toFixed(1)} ${(circ - dash).toFixed(1)}" transform="rotate(-90 28 28)" />
      </svg>
      <div class="mini-ring-txt">
        <div class="t1">${escHtmlApp(line1)}</div>
        <div class="t2">${escHtmlApp(line2)}</div>
      </div>
    </div>`;
}

function renderDurationBar(waitS, genS, toolS, retryS, totalS) {
  const sum = Math.max(0.01, (waitS || 0) + (genS || 0) + (toolS || 0) + (retryS || 0));
  return `
    <div class="dur-bar-cell">
      <div class="dur-track" title="首Token等待 ${fmtDurApp(waitS)} | 模型生成 ${fmtDurApp(genS)} | 工具 ${fmtDurApp(toolS)} | 重试 ${fmtDurApp(retryS)}">
        <div style="width:${(((waitS || 0) / sum) * 100).toFixed(1)}%;background:#3b82f6"></div>
        <div style="width:${(((genS || 0) / sum) * 100).toFixed(1)}%;background:#22d3ee"></div>
        <div style="width:${(((toolS || 0) / sum) * 100).toFixed(1)}%;background:#f59e0b"></div>
        <div style="width:${(((retryS || 0) / sum) * 100).toFixed(1)}%;background:#ef4444"></div>
      </div>
      <span class="mono" style="width:56px;text-align:right">${fmtDurApp(totalS)}</span>
    </div>`;
}

function buildCtxTlSvg(turns, mode, pinnedIdx, focusedCat, gran, overlay) {
  if (!turns || !turns.length) {
    return '<div class="muted" style="padding:20px;text-align:center">暂无曲线</div>';
  }
  const series = gran === 'turn'
    ? Array.from(
        turns
          .reduce((map, t, idx) => {
            const tn = t.turn_num || idx + 1;
            const cur = map.get(tn);
            if (!cur) {
              map.set(tn, { ...t, _origIdx: idx, dur_s: Number(t.dur_s || 0), delta_cats: { ...(t.delta_cats || {}) } });
            } else {
              cur.step_index = t.step_index;
              cur._origIdx = idx;
              cur.total = t.total;
              cur.cats = t.cats || cur.cats;
              cur.dur_s = Math.round((cur.dur_s + Number(t.dur_s || 0)) * 10) / 10;
              cur.tps = t.tps || cur.tps;
              cur.cache_hit_rate = t.cache_hit_rate;
              cur.compacted = cur.compacted || t.compacted;
              cur.had_error = cur.had_error || t.had_error;
              if (t.delta_cats) {
                for (const c of CTX_CAT_DEF) {
                  cur.delta_cats[c.key] = (cur.delta_cats[c.key] || 0) + (t.delta_cats[c.key] || 0);
                }
              }
            }
            return map;
          }, new Map())
          .values(),
      )
    : turns.map((t, idx) => ({ ...t, _origIdx: idx }));

  const W = 540;
  const H = 168;
  const padL = 46;
  const padR = overlay !== 'none' ? 40 : 12;
  const padT = 16;
  const padB = 20;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const n = series.length;
  const xOf = (i) => padL + (n === 1 ? plotW / 2 : (i / (n - 1)) * plotW);
  const cats = focusedCat ? CTX_CAT_DEF.filter((c) => c.key === focusedCat) : CTX_CAT_DEF;

  const getVal = (pt, key) => {
    const src = mode === 'delta' ? pt.delta_cats : pt.cats;
    if (src && typeof src[key] === 'number') return Math.max(0, src[key]);
    return !focusedCat && key === 'tool_result'
      ? Math.max(0, mode === 'delta' ? Math.abs(pt.delta || 0) : pt.total || 0)
      : 0;
  };

  const totals = series.map((pt) => cats.reduce((sum, c) => sum + getVal(pt, c.key), 0));
  const maxY = Math.max(100, ...totals);
  const yOf = (v) => padT + plotH - (Math.max(0, v) / maxY) * plotH;

  let grid = '';
  for (let g = 0; g <= 3; g++) {
    const v = (maxY * g) / 3;
    const y = yOf(v);
    grid += `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="rgba(148,163,184,0.12)" stroke-dasharray="${g === 0 ? '0' : '2,3'}"/>`;
    grid += `<text x="${padL - 5}" y="${(y + 3).toFixed(1)}" text-anchor="end" fill="#64748b" font-size="9" font-family="ui-monospace,monospace">${fmtTokApp(Math.round(v))}</text>`;
  }

  const base = new Array(n).fill(0);
  let areas = '';
  for (const cat of cats) {
    const top = [];
    const bot = [];
    for (let i = 0; i < n; i++) {
      const x = xOf(i).toFixed(1);
      const bv = base[i];
      const tv = bv + getVal(series[i], cat.key);
      base[i] = tv;
      top.push(`${x},${yOf(tv).toFixed(1)}`);
      bot.push(`${x},${yOf(bv).toFixed(1)}`);
    }
    if (n === 1) {
      const yT = yOf(base[0]).toFixed(1);
      const yB = yOf(base[0] - getVal(series[0], cat.key)).toFixed(1);
      areas += `<rect x="${padL + 10}" y="${yT}" width="${Math.max(8, plotW - 20)}" height="${Math.max(1, Number(yB) - Number(yT))}" fill="${cat.color}" opacity="0.84"/>`;
    } else {
      areas += `<path d="M ${top.join(' L ')} L ${bot.reverse().join(' L ')} Z" fill="${cat.color}" opacity="${focusedCat ? '0.88' : '0.80'}"/>`;
    }
  }

  let ovHtml = '';
  if (overlay !== 'none' && n >= 2) {
    const ovVals = series.map((pt) =>
      overlay === 'tps' ? Number(pt.tps || 0) : overlay === 'cache' ? Math.round(Number(pt.cache_hit_rate || 0) * 100) : Number(pt.dur_s || 0),
    );
    const ovMax = overlay === 'cache' ? 100 : Math.max(1, ...ovVals);
    const ovCol = overlay === 'tps' ? 'var(--amber)' : overlay === 'cache' ? 'var(--green)' : 'var(--blue)';
    const ovPts = ovVals.map((v, i) => `${xOf(i).toFixed(1)},${(padT + plotH - (v / ovMax) * plotH).toFixed(1)}`).join(' ');
    ovHtml += `<polyline points="${ovPts}" fill="none" stroke="${ovCol}" stroke-width="1.5" opacity="0.92"/>`;
    const fmtOv = (v) => (overlay === 'cache' ? `${Math.round(v)}%` : overlay === 'tps' ? `${Math.round(v)}` : `${v.toFixed(0)}s`);
    for (let g = 1; g <= 3; g++) {
      const v = (ovMax * g) / 3;
      const y = padT + plotH - (g / 3) * plotH;
      ovHtml += `<text x="${W - padR + 5}" y="${(y + 3).toFixed(1)}" text-anchor="start" fill="${ovCol}" opacity="0.82" font-size="8.5" font-family="ui-monospace,monospace">${fmtOv(v)}</text>`;
    }
  }

  let flags = '';
  let hits = '';
  const hitW = n > 1 ? plotW / (n - 1) : plotW;
  series.forEach((pt, i) => {
    const cx = xOf(i);
    const sel = pt._origIdx === pinnedIdx;
    if (pt.compacted) flags += `<circle cx="${cx.toFixed(1)}" cy="7" r="3" fill="#facc15"/>`;
    else if (pt.had_error) flags += `<circle cx="${cx.toFixed(1)}" cy="7" r="2.8" fill="#ef4444"/>`;
    if (sel) {
      flags += `<line x1="${cx.toFixed(1)}" y1="${padT}" x2="${cx.toFixed(1)}" y2="${H - padB}" stroke="var(--text)" stroke-width="1.2" stroke-dasharray="2,2" opacity="0.85"/>`;
      flags += `<circle cx="${cx.toFixed(1)}" cy="${yOf(totals[i]).toFixed(1)}" r="3.6" fill="var(--text)" stroke="var(--bg)" stroke-width="1.2"/>`;
    }
    const hx = Math.max(padL, cx - hitW / 2);
    const hw = Math.max(4, Math.min(W - padR - hx, hitW));
    hits += `<rect class="ctx-tl-hit" data-ti="${pt._origIdx}" x="${hx.toFixed(1)}" y="${padT}" width="${hw.toFixed(1)}" height="${plotH}" fill="transparent" style="cursor:pointer"/>`;
  });

  const xIdxs = n <= 5 ? series.map((_, i) => i) : [0, Math.floor(n / 3), Math.floor((2 * n) / 3), n - 1];
  let xTicks = '';
  for (const i of new Set(xIdxs)) {
    const pt = series[i];
    const lbl = gran === 'turn' ? `T${pt.turn_num || i + 1}` : `#${pt.step_index}`;
    xTicks += `<text x="${xOf(i).toFixed(1)}" y="${H - 5}" text-anchor="middle" fill="#64748b" font-size="9" font-family="ui-monospace,monospace">${lbl}</text>`;
  }

  return `<svg viewBox="0 0 ${W} ${H}" width="100%" height="${H}" style="display:block">${grid}${areas}${ovHtml}${flags}${xTicks}${hits}</svg>`;
}

// Compatibility aliases for sibling insights/js modules (compare.js, budget.js, notes-ui.js, palette.js, report.js)
const K = escHtmlApp;
const ve = fmtTokApp;
const uo = fmtPctApp;
const Re = fmtDurApp;
const Jv = fmtTimeApp;
const A0 = fmtDateTimeApp;
const U0 = fmtRelTimeApp;
const Hd = renderDonutSvg;
const D0 = renderMiniRingSvg;
