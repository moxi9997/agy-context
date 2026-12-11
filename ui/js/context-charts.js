    // ---------- TAB 2: STATS & CONTEXT INSIGHTS (SINGLE SESSION) ----------
    const CTX_CAT_META = [
      { key: 'system', label: '系统提示与注入', color: '#6366f1' },
      { key: 'tool_def', label: '工具调用与参数', color: '#f59e0b' },
      { key: 'user', label: '用户消息', color: '#22c55e' },
      { key: 'skill', label: '技能注入', color: '#a855f7' },
      { key: 'assistant', label: '助手消息与思考', color: '#38bdf8' },
      { key: 'tool_result', label: '工具结果', color: '#14b8a6' },
    ];

    function renderMiniMarkdown(text, query = '') {
      let s = esc(String(text || ''));
      // Fenced code blocks
      s = s.replace(/```[^\n]*\n([\s\S]*?)```/g, (_, code) => `<pre><code>${code}</code></pre>`);
      // Headings
      s = s.replace(/^###\s+(.+)$/gm, '<h4>$1</h4>').replace(/^##\s+(.+)$/gm, '<h3>$1</h3>');
      // Inline code & bold
      s = s.replace(/`([^`\n]+)`/g, '<code>$1</code>').replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
      // Line breaks outside <pre>
      s = s.replace(/\n/g, '<br>');
      if (query && query.trim()) {
        try {
          const safeRe = new RegExp(`(${query.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi');
          s = s.replace(/(>[^<]*<)/g, (seg) => seg.replace(safeRe, '<mark>$1</mark>'));
        } catch {}
      }
      return s;
    }

    function aggregateSeries(turns, gran) {
      if (!turns || !turns.length) return [];
      if (gran !== 'turn') return turns.map((t, origIdx) => ({ ...t, _origIdx: origIdx }));
      const byTurn = new Map();
      turns.forEach((t, origIdx) => {
        const tn = t.turn_num || (origIdx + 1);
        const cur = byTurn.get(tn);
        if (!cur) {
          byTurn.set(tn, {
            ...t,
            _origIdx: origIdx,
            dur_s: Number(t.dur_s || 0),
            delta_cats: { ...(t.delta_cats || {}) },
          });
        } else {
          cur.step_index = t.step_index;
          cur._origIdx = origIdx;
          cur.total = t.total;
          cur.cats = t.cats || cur.cats;
          cur.dur_s = Math.round((cur.dur_s + Number(t.dur_s || 0)) * 10) / 10;
          cur.tps = t.tps || cur.tps;
          cur.cache_hit_rate = t.cache_hit_rate;
          cur.compacted = cur.compacted || t.compacted;
          cur.had_error = cur.had_error || t.had_error;
          if (t.delta_cats) {
            for (const c of CTX_CAT_META) {
              cur.delta_cats[c.key] = (cur.delta_cats[c.key] || 0) + (t.delta_cats[c.key] || 0);
            }
          }
        }
      });
      return Array.from(byTurn.values());
    }

    function renderTimelineSvg(turns, mode, pinnedIdx, focusedCat, gran, overlay) {
      const series = aggregateSeries(turns, gran);
      if (!series.length) {
        return `<div style="color:var(--text-dim);font-size:11px;padding:12px 0;text-align:center">暂无逐轮 Token 记录</div>`;
      }
      const W = 440, H = 138;
      const padL = 42, padR = overlay !== 'none' ? 36 : 10, padT = 16, padB = 18;
      const plotW = W - padL - padR;
      const plotH = H - padT - padB;
      const n = series.length;
      const xOf = (i) => padL + (n === 1 ? plotW / 2 : (i / (n - 1)) * plotW);

      const activeCats = focusedCat
        ? CTX_CAT_META.filter((c) => c.key === focusedCat)
        : CTX_CAT_META;

      const getVal = (pt, key) => {
        const src = mode === 'delta' ? pt.delta_cats : pt.cats;
        if (src && typeof src[key] === 'number') return Math.max(0, src[key]);
        if (!focusedCat && key === 'tool_result') return Math.max(0, mode === 'delta' ? Math.abs(pt.delta || 0) : (pt.total || 0));
        return 0;
      };

      const totals = series.map((pt) => activeCats.reduce((sum, c) => sum + getVal(pt, c.key), 0));
      const maxY = Math.max(100, ...totals);
      const yOf = (v) => padT + plotH - (Math.max(0, v) / maxY) * plotH;

      // Grid + Left Y ticks
      let gridHtml = '';
      for (let g = 0; g <= 3; g++) {
        const v = (maxY * g) / 3;
        const y = yOf(v);
        gridHtml += `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="var(--svg-grid)" stroke-dasharray="${g === 0 ? '0' : '2,3'}"/>`;
        gridHtml += `<text x="${padL - 4}" y="${(y + 3).toFixed(1)}" text-anchor="end" fill="var(--svg-axis)" font-size="8.5" font-family="ui-monospace,monospace">${fmtNum(Math.round(v))}</text>`;
      }

      // Stacked area polygons
      const runningBase = new Array(n).fill(0);
      let areasHtml = '';
      for (const cat of activeCats) {
        const topPts = [];
        const botPts = [];
        for (let i = 0; i < n; i++) {
          const x = xOf(i).toFixed(1);
          const bVal = runningBase[i];
          const tVal = bVal + getVal(series[i], cat.key);
          runningBase[i] = tVal;
          topPts.push(`${x},${yOf(tVal).toFixed(1)}`);
          botPts.push(`${x},${yOf(bVal).toFixed(1)}`);
        }
        if (n === 1) {
          const x0 = padL + 8, x1 = W - padR - 8;
          const yT = yOf(runningBase[0]).toFixed(1);
          const yB = yOf(runningBase[0] - getVal(series[0], cat.key)).toFixed(1);
          areasHtml += `<rect x="${x0}" y="${yT}" width="${Math.max(6, x1 - x0)}" height="${Math.max(1, Number(yB) - Number(yT))}" fill="${cat.color}" opacity="0.82" />`;
        } else {
          const d = `M ${topPts.join(' L ')} L ${botPts.reverse().join(' L ')} Z`;
          areasHtml += `<path d="${d}" fill="${cat.color}" opacity="${focusedCat ? '0.86' : '0.78'}" />`;
        }
      }

      // Overlay curve (dur / tps / cache) on Right Y-axis
      let overlayHtml = '';
      if (overlay !== 'none' && n >= 2) {
        const ovVals = series.map((pt) => {
          if (overlay === 'tps') return Number(pt.tps || 0);
          if (overlay === 'cache') return Math.round(Number(pt.cache_hit_rate || 0) * 100);
          return Number(pt.dur_s || 0);
        });
        const ovMax = overlay === 'cache' ? 100 : Math.max(1, ...ovVals);
        const ovColor = overlay === 'tps' ? 'var(--yellow)' : (overlay === 'cache' ? 'var(--green)' : 'var(--blue)');
        const ovPts = ovVals.map((v, i) => `${xOf(i).toFixed(1)},${(padT + plotH - (v / ovMax) * plotH).toFixed(1)}`).join(' ');
        overlayHtml += `<polyline points="${ovPts}" fill="none" stroke="${ovColor}" stroke-width="1.35" opacity="0.92" />`;
        const fmtOv = (v) => overlay === 'cache' ? `${Math.round(v)}%` : (overlay === 'tps' ? `${Math.round(v)}` : `${v.toFixed(0)}s`);
        for (let g = 1; g <= 3; g++) {
          const v = (ovMax * g) / 3;
          const y = padT + plotH - (g / 3) * plotH;
          overlayHtml += `<text x="${W - padR + 4}" y="${(y + 3).toFixed(1)}" text-anchor="start" fill="${ovColor}" opacity="0.8" font-size="8" font-family="ui-monospace,monospace">${fmtOv(v)}</text>`;
        }
      }

      // Flags + X labels + interactive hit columns
      let flagsHtml = '';
      let hitsHtml = '';
      const stepHitW = n > 1 ? plotW / (n - 1) : plotW;
      series.forEach((pt, i) => {
        const cx = xOf(i);
        const isSel = pt._origIdx === pinnedIdx;
        if (pt.compacted) flagsHtml += `<circle cx="${cx.toFixed(1)}" cy="7" r="3" fill="#facc15" />`;
        else if (pt.had_error) flagsHtml += `<circle cx="${cx.toFixed(1)}" cy="7" r="2.7" fill="#ef4444" />`;
        if (isSel) {
          flagsHtml += `<line x1="${cx.toFixed(1)}" y1="${padT}" x2="${cx.toFixed(1)}" y2="${H - padB}" stroke="var(--svg-marker)" stroke-width="1.2" stroke-dasharray="2,2" opacity="0.85"/>`;
          flagsHtml += `<circle cx="${cx.toFixed(1)}" cy="${yOf(totals[i]).toFixed(1)}" r="3.4" fill="var(--svg-marker)" stroke="var(--svg-marker-ring)" stroke-width="1.2"/>`;
        }
        const hx = Math.max(padL, cx - stepHitW / 2);
        const hw = Math.max(4, Math.min(W - padR - hx, stepHitW));
        const cy = yOf(totals[i]);
        const pctX = Math.round((cx / W) * 100);
        hitsHtml += `<rect class="tl-bar" data-ti="${pt._origIdx}" data-cx="${cx.toFixed(1)}" data-cy="${cy.toFixed(1)}" data-px="${pctX}" x="${hx.toFixed(1)}" y="${padT}" width="${hw.toFixed(1)}" height="${plotH}" fill="transparent" style="cursor:pointer"/>`;
      });

      const xTickIdxs = n <= 4 ? series.map((_, i) => i) : [0, Math.floor(n / 3), Math.floor((2 * n) / 3), n - 1];
      let xTicksHtml = '';
      for (const idx of new Set(xTickIdxs)) {
        const pt = series[idx];
        const lbl = gran === 'turn' ? `T${pt.turn_num || idx + 1}` : `#${pt.step_index}`;
        xTicksHtml += `<text x="${xOf(idx).toFixed(1)}" y="${H - 4}" text-anchor="middle" fill="var(--svg-axis)" font-size="8.5" font-family="ui-monospace,monospace">${lbl}</text>`;
      }

      return `
        <div class="tl-chart-box">
          <svg class="tl-svg" viewBox="0 0 ${W} ${H}">
            ${gridHtml}
            ${areasHtml}
            ${overlayHtml}
            ${flagsHtml}
            <g class="tl-hover-g" style="display:none;pointer-events:none">
              <line class="tl-hover-line" x1="0" y1="${padT}" x2="0" y2="${H - padB}" stroke="var(--cyan)" stroke-width="1" stroke-dasharray="2,2" opacity="0.82"/>
              <circle class="tl-hover-dot" cx="0" cy="0" r="3.4" fill="var(--cyan)" stroke="var(--svg-marker-ring)" stroke-width="1.3"/>
            </g>
            ${xTicksHtml}
            ${hitsHtml}
          </svg>
          <div class="tl-hud" id="tlHud" aria-hidden="true"></div>
        </div>`;
    }

    function renderTurnBriefHtml(turn, idx, totalTurns) {
      if (!turn) return '';
      const deltaStr = `${turn.delta >= 0 ? '+' : ''}${fmtNum(turn.delta)}`;
      const deltaColor = turn.delta < 0 ? 'var(--green)' : (turn.delta > 15000 ? 'var(--yellow)' : 'var(--cyan)');
      const inToolsStr = (turn.in_tools && turn.in_tools.length) ? turn.in_tools.join(', ') : '无新增工具输出';
      const respStr = turn.response_preview
        || (turn.tools_called && turn.tools_called.length ? `调用工具: ${turn.tools_called.join(', ')}` : '')
        || turn.thinking_preview
        || '模型响应';
      return `
        <div class="brief-box">
          <div class="brief-hdr">
            <span class="badge badge-tool">第 ${idx + 1}/${totalTurns} 轮 · #${turn.step_index}</span>
            <span style="color:${deltaColor};font-weight:700">vs 上轮 ${deltaStr}</span>
            <span class="badge-meta">Prompt ${fmtNum(turn.input_tokens)}</span>
            <span class="badge-meta">Cache ${fmtNum(turn.cache_read_tokens)} (${fmtPct(turn.cache_hit_rate)})</span>
            <span class="badge-meta">Out ${fmtNum(turn.output_tokens)}</span>
            ${turn.compacted ? `<span class="badge badge-user">触发压缩</span>` : ''}
            ${turn.had_error ? `<span class="badge badge-error">前置重试</span>` : ''}
          </div>
          <div class="brief-row"><span class="brief-k">User</span><span class="brief-v">${esc(turn.user_prompt || '—')}</span></div>
          <div class="brief-row"><span class="brief-k">In</span><span class="brief-v" style="color:var(--text-muted)">${esc(inToolsStr)}</span></div>
          <div class="brief-row"><span class="brief-k">Resp</span><span class="brief-v">${esc(respStr)}</span></div>
        </div>`;
    }

    function buildDonutSvg(segs, bigTxt, smTxt) {
      const size = 76, stroke = 9, r = (size - stroke) / 2, c = 2 * Math.PI * r;
      let off = 0;
      const tot = Math.max(0.0001, segs.reduce((a, x) => a + (Number(x.val) || 0), 0));
      const arcs = segs.map((x) => {
        const len = Math.max(0, (Number(x.val) || 0) / tot) * c;
        const cur = -off; off += len;
        if (len < 0.3) return '';
        return `<circle cx="${size/2}" cy="${size/2}" r="${r}" fill="none" stroke="${x.color}" stroke-width="${stroke}" stroke-dasharray="${len.toFixed(1)} ${(c-len).toFixed(1)}" stroke-dashoffset="${cur.toFixed(1)}" transform="rotate(-90 ${size/2} ${size/2})" />`;
      }).join('');
      return `
        <div class="donut-wrap">
          <svg viewBox="0 0 ${size} ${size}" style="width:100%;height:100%;display:block">
            <circle cx="${size/2}" cy="${size/2}" r="${r}" fill="none" stroke="rgba(148,163,184,0.14)" stroke-width="${stroke}" />
            ${arcs}
          </svg>
          <div class="donut-txt"><div class="b">${esc(bigTxt)}</div><div class="s">${esc(smTxt)}</div></div>
        </div>`;
    }

    function fmtPreciseDur(sec) {
      const s = Number(sec || 0);
      if (s <= 0) return '—';
      if (s < 1) return `${Math.round(s * 1000)} ms`;
      if (s < 60) return `${s.toFixed(2)} s`;
      return `${(s / 60).toFixed(1)} min`;
    }

    function fmtMsStamp(ms) {
      if (!ms) return '';
      const d = new Date(ms);
      const p = (n, l = 2) => String(n).padStart(l, '0');
      return `${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}.${p(d.getMilliseconds(), 3)}`;
    }

