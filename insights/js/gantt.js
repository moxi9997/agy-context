// Collapsed-by-default Turn Gantt Waterfall for Global Dashboard single-session Turns view
function renderAppTurnGantt(ut) {
  const subs = Array.isArray(ut?.substeps) ? ut.substeps : [];
  if (subs.length < 1) return '';
  const isOpen = C.openGanttTurns.has(ut.turn_num);
  const calcSpan = subs.reduce((mx, sb, idx) => {
    const off = Number.isFinite(Number(sb.offset_s)) ? Number(sb.offset_s) : idx * 0.5;
    const end = Number.isFinite(Number(sb.end_s)) ? Number(sb.end_s) : (off + Math.max(0.05, Number(sb.total_s || 0)));
    return Math.max(mx, end);
  }, 0);
  const span = Math.max(0.2, Number(ut.span_s || 0), calcSpan);

  let body = '';
  if (isOpen) {
    const rows = subs.map((sb) => {
      const off = Number.isFinite(Number(sb.offset_s)) ? Number(sb.offset_s) : 0;
      const dur = Math.max(0.05, Number(sb.total_s || 0));
      const leftPct = Math.min(96, Math.max(0, (off / span) * 100));
      const widthPct = Math.min(100 - leftPct, Math.max(2.5, (dur / span) * 100));
      const w = Number(sb.wait_s || 0), g = Number(sb.gen_s || 0), t = Number(sb.tool_s || 0), r = Number(sb.retry_s || 0);
      const tot = Math.max(0.01, w + g + t + r);
      return `
        <div class="app-gantt-row" title="#${sb.sub_num} ${K(sb.action_summary || '')}">
          <span class="app-gantt-lbl mono">#${sb.sub_num} ${K((sb.tools?.[0]?.name || sb.action_summary || 'step').slice(0, 14))}</span>
          <div class="app-gantt-track">
            <div class="app-gantt-bar" style="left:${leftPct.toFixed(1)}%;width:${widthPct.toFixed(1)}%">
              <div style="width:${(w / tot * 100).toFixed(1)}%;background:#3b82f6"></div>
              <div style="width:${(g / tot * 100).toFixed(1)}%;background:#22d3ee"></div>
              <div style="width:${(t / tot * 100).toFixed(1)}%;background:#f59e0b"></div>
              <div style="width:${(r / tot * 100).toFixed(1)}%;background:#ef4444"></div>
            </div>
          </div>
          <span class="mono" style="font-size:10.5px;text-align:right">${Re(sb.total_s)}</span>
        </div>`;
    }).join('');
    body = `
      <div class="app-gantt-body">
        <div class="app-gantt-ruler mono"><span>0s</span><span>${Re(span * 0.5)}</span><span>${Re(span)}</span></div>
        ${rows}
      </div>`;
  }

  return `
    <div class="app-gantt-box">
      <div class="app-gantt-hdr" data-app-gantt="${ut.turn_num}">
        <span><span class="dim" style="margin-right:4px">${isOpen ? '▾' : '▸'}</span>${trApp('甘特时间轴 (Waterfall)', 'Gantt Waterfall')}</span>
        <span class="mono dim" style="font-size:10.5px">${subs.length} ${trApp('步', 'steps')} · ${Re(span)} · <span style="color:var(--cyan)">${isOpen ? trApp('收起', 'Hide') : trApp('展开', 'Show')}</span></span>
      </div>
      ${body}
    </div>`;
}
