/**
 * AGY Context — Single-Session Detail Drill-Down, Inline Context View & Updater Modal.
 * Supports Antigravity SQLite sessions as well as Codex CLI / Claude Code / Gemini CLI sessions.
 */

function renderSessionTurnsTab(data) {
  const turns = data.user_turns || [];
  const ordered = appState.turnsOrder === 'desc' ? turns.slice().reverse() : turns;
  const toolColors = {
    run_command: '#3b82f6',
    edit_file: '#f59e0b',
    write_file: '#22c55e',
    read_file: '#38bdf8',
    search_web: '#a855f7',
  };

  const rowsHtml = ordered
    .map((turn) => {
      const isOpen = appState.openTurns.has(turn.turn_num);
      const pills = [
        turn.failed_tools > 0 ? `<span class="tpill fail">失败 ${turn.failed_tools}</span>` : '',
        ...(turn.tools || []).map(
          ([name, cnt]) =>
            `<span class="tpill"><span class="sq" style="background:${toolColors[name] || '#94a3b8'};border-radius:50%"></span>${escHtmlApp(name)} ×${cnt}</span>`,
        ),
        turn.output_chars > 0 ? `<span class="tpill muted">→ ${fmtTokApp(turn.output_chars)} 字符</span>` : '',
      ].join('');

      let subHtml = '';
      if (isOpen && Array.isArray(turn.substeps)) {
        subHtml =
          (turn.substeps.length ? `<tr class="sub-detail-row"><td colspan="11">${renderAppTurnGantt(turn)}</td></tr>` : '') +
          turn.substeps
            .map((sub) => {
              const subKey = `${turn.turn_num}:${sub.sub_num}`;
              const subOpen = appState.openSubsteps.has(subKey);
              const detailRow = subOpen
                ? `<tr class="sub-detail-row">
                    <td colspan="11">
                      <div class="detail-box">
                        ${sub.errors?.length ? `<div style="color:var(--red)" class="mono">✕ 重试记录：${sub.errors.map(escHtmlApp).join(' | ')}</div>` : ''}
                        ${sub.reply_text ? `<div><div class="dim mono" style="margin-bottom:4px">回答 · ${sub.reply_chars} 字符</div><div class="detail-pre">${escHtmlApp(sub.reply_text)}</div></div>` : ''}
                        ${sub.thought_text ? `<div><div class="dim mono" style="margin-bottom:4px">思考摘要</div><div class="detail-pre" style="color:var(--muted)">${escHtmlApp(sub.thought_text)}</div></div>` : ''}
                        ${
                          sub.tools?.length
                            ? `<div>
                                <div class="dim mono" style="margin-bottom:4px">步骤动作 (${sub.tools.length})</div>
                                <div style="display:flex;flex-direction:column;gap:4px">
                                  ${sub.tools
                                    .map(
                                      (tl) =>
                                        `<div class="l-code">#${tl.idx} [${escHtmlApp(tl.name)}] ${escHtmlApp(tl.command || tl.summary)} ${tl.exit_code !== null && tl.exit_code !== undefined ? `(exit ${tl.exit_code})` : ''} · ${fmtDurApp(tl.dur_s)}</div>`,
                                    )
                                    .join('')}
                                </div>
                              </div>`
                            : ''
                        }
                      </div>
                    </td>
                  </tr>`
                : '';

              return `
                <tr class="sub-row" data-toggle-sub="${escHtmlApp(subKey)}" style="cursor:pointer">
                  <td class="mono" style="padding-left:22px">第 ${sub.sub_num} 步 · <span style="color:var(--cyan)">${subOpen ? '收起' : '详情'}</span></td>
                  <td class="mono muted">${fmtDateTimeApp(sub.ts_ms)}</td>
                  <td style="max-width:300px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escHtmlApp(sub.action_summary)}</td>
                  <td class="mono">${sub.context_tokens ? fmtTokApp(sub.context_tokens) : '—'}</td>
                  <td class="mono">${sub.output_tokens ? fmtTokApp(sub.output_tokens) : '—'}</td>
                  <td class="mono">${sub.context_tokens ? fmtPctApp(sub.cache_hit_rate) : '—'}</td>
                  <td class="mono">${fmtDurApp(sub.ttft_s)}</td>
                  <td class="mono">${fmtDurApp(sub.model_s)}</td>
                  <td class="mono">${sub.tps ? `${sub.tps} tok/s` : '—'}</td>
                  <td class="mono">${sub.tool_s ? fmtDurApp(sub.tool_s) : '—'}</td>
                  <td>${renderDurationBar(sub.wait_s, sub.gen_s, sub.tool_s, sub.retry_s, sub.total_s)}</td>
                </tr>
                ${detailRow}`;
            })
            .join('');
      }

      return `
        <tr class="turn-row ${isOpen ? 'open' : ''}" data-toggle-turn="${turn.turn_num}">
          <td class="mono">
            <strong>第 ${turn.turn_num} 轮</strong> · <span style="color:var(--cyan)">${fmtTimeApp(turn.created_ts)}</span>
            ${turn.retry_count > 0 ? `<span class="tpill retry">重试 ${turn.retry_count} 次</span>` : ''}
          </td>
          <td style="max-width:240px;font-weight:500">${escHtmlApp(turn.trigger)}</td>
          <td style="max-width:300px">${pills || `<span class="muted">${escHtmlApp(turn.reply_preview || '直接回复')}</span>`}</td>
          <td class="mono"><strong>${fmtTokApp(turn.context_tokens)}</strong></td>
          <td class="mono">${fmtTokApp(turn.output_tokens)}</td>
          <td class="mono">${fmtPctApp(turn.cache_hit_rate)}</td>
          <td class="mono">${fmtDurApp(turn.ttft_s)}</td>
          <td class="mono">${fmtDurApp(turn.model_s)}</td>
          <td class="mono">${turn.tps ? `${turn.tps} tok/s` : '—'}</td>
          <td class="mono">${turn.tool_s ? fmtDurApp(turn.tool_s) : '—'}</td>
          <td>${renderDurationBar(turn.wait_s, turn.gen_s, turn.tool_s, turn.retry_s, turn.total_s)}</td>
        </tr>
        ${subHtml}`;
    })
    .join('');

  return `
    <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
      <span class="muted">点击任意轮次行展开子步骤，点击子步骤「详情」查看完整回答、思考与真实命令（蓝=首Token等待 · 青=模型生成 · 橙=工具 · 红=重试）</span>
      <div style="display:flex;gap:6px">
        <div class="seg-group">
          <button class="seg-btn ${appState.turnsOrder === 'desc' ? 'active' : ''}" data-torder="desc">最新在前</button>
          <button class="seg-btn ${appState.turnsOrder === 'asc' ? 'active' : ''}" data-torder="asc">按时间顺序</button>
        </div>
        <button class="btn" id="btnToggleAllTurns">${appState.openTurns.size > 0 ? '收起全部' : '展开全部'}</button>
      </div>
    </div>
    <div class="turn-table-wrap">
      <table class="turn-tbl">
        <thead>
          <tr>
            <th>轮次 / 步骤</th><th>触发</th><th>执行内容</th><th>上下文</th><th>输出</th>
            <th>缓存命中</th><th>首 token</th><th>模型用时</th><th>输出速度</th><th>工具用时</th><th>总用时</th>
          </tr>
        </thead>
        <tbody>${rowsHtml || '<tr><td colspan="11" class="loading">暂无轮次记录</td></tr>'}</tbody>
      </table>
    </div>`;
}

function renderSessionContextTab(data) {
  const ctx = data.context || {};
  const timing = ctx.timing_summary || { wait_s: 0, gen_s: 0, tool_s: 0, retry_s: 0, total_s: 0, segments: [] };
  const breakdown = (ctx.breakdown || []).filter((w) => w.key !== 'remaining').map((w) => ({ ...w, val: w.tokens }));
  const tokDonut = renderDonutSvg(breakdown, 94, 11, fmtTokApp(ctx.cumulative_tokens), '累计量');

  const timeParts = [
    { label: '模型等待 (TTFT)', color: '#3b82f6', val: timing.wait_s },
    { label: '模型思考与回复', color: '#a855f7', val: timing.gen_s },
    { label: '工具执行', color: '#22c55e', val: timing.tool_s },
    { label: '重试损耗', color: '#ef4444', val: timing.retry_s },
  ];
  const totalTime = Math.max(1, timing.total_s || 1);
  const timeDonut = renderDonutSvg(timeParts, 94, 11, fmtDurApp(timing.total_s), '总耗时');
  const segCol = { wait: '#3b82f6', gen: '#a855f7', tool: '#22c55e', retry: '#ef4444' };
  const segBarHtml = (timing.segments || [])
    .map(([k, sec]) => `<div style="flex:${Math.max(0.2, sec)};background:${segCol[k] || '#64748b'}" title="${k}: ${sec}s"></div>`)
    .join('');

  const turns = ctx.turns || [];
  const pinIdx =
    appState.pinnedTurnIdx !== null && appState.pinnedTurnIdx < turns.length
      ? appState.pinnedTurnIdx
      : turns.length
        ? turns.length - 1
        : null;
  const pinned = pinIdx !== null ? turns[pinIdx] : null;
  const tlMode = appState.tlMode || 'total';
  const tlGran = appState.tlGran || 'step';
  const tlOv = appState.tlOv || 'dur';
  const fCat = appState.focusedCat || null;
  const cbMode = appState.cbMode || 'full';
  const cbCmp = appState.cbCmp || 'step';
  const cbSort = appState.cbSort || 'size';
  const cbRmode = appState.cbRmode || 'md';
  const cbQ = appState.cbQuery || '';
  const bCats = ctx.browser_categories?.length ? ctx.browser_categories : ctx.context_browser || [];
  const fCatObj = fCat ? bCats.find((w) => w.key === fCat) : null;
  const catsSnap = pinned?.cats || null;
  const diffSnap =
    cbCmp === 'turn' ? pinned?.turn_diff_cats || pinned?.delta_cats || null : pinned?.step_diff_cats || pinned?.delta_cats || null;
  const estTotal = bCats.reduce((sum, w) => sum + (catsSnap ? Number(catsSnap[w.key] || 0) : Number(w.approx_tokens || 0)), 0);

  const propBarHtml = bCats
    .map((w) => {
      const val = catsSnap ? Number(catsSnap[w.key] || 0) : Number(w.approx_tokens || 0);
      const pw = estTotal > 0 ? Math.max(0.6, (val / estTotal) * 100) : 0;
      const dim = fCat && fCat !== w.key ? 'dim' : '';
      return `<div class="cb-prop-seg ${dim}" data-focus-cat="${escHtmlApp(w.key)}" style="width:${pw.toFixed(2)}%;background:${w.color}" title="${escHtmlApp(w.label)}: ≈${fmtTokApp(val)}"></div>`;
    })
    .join('');

  const catLegendHtml = bCats
    .map((w) => {
      const val = catsSnap ? Number(catsSnap[w.key] || 0) : Number(w.approx_tokens || 0);
      const pct = pinned?.total > 0 ? Math.round((val / pinned.total) * 100) : Math.round(w.pct || 0);
      const dim = fCat && fCat !== w.key ? 'opacity:0.45' : '';
      return `<span data-focus-cat="${escHtmlApp(w.key)}" style="cursor:pointer;display:inline-flex;align-items:center;gap:4px;font-size:11px;${dim}"><span class="sq" style="background:${w.color}"></span>${escHtmlApp(w.label)} <strong class="mono">≈${fmtTokApp(val)}</strong> <span class="muted">${pct}%</span></span>`;
    })
    .join('');

  const timelineSvg = buildCtxTlSvg(turns, tlMode, pinIdx, fCat, tlGran, tlOv);

  const browserRowsHtml = bCats
    .map((w) => {
      const open = appState.openBrowserKeys.has(w.key);
      const isFocused = fCat === w.key;
      const dTok = diffSnap ? Number(diffSnap[w.key] || 0) : Number(w.delta_tokens || 0);
      const cTok = cbMode === 'delta' ? dTok : catsSnap ? Number(catsSnap[w.key] || 0) : Number(w.approx_tokens || 0);
      const cPct = pinned?.total > 0 ? Math.round((Math.abs(cTok) / pinned.total) * 1000) / 10 : w.pct || 0;

      let body = '';
      if (open) {
        let items = (w.items || []).slice();
        if (pinned && appState.pinnedTurnIdx !== null && w.key !== 'tool_def') {
          items = items.filter((it) => !it.step_idx || it.step_idx <= pinned.step_index);
        }
        const ql = cbQ.trim().toLowerCase();
        if (ql) items = items.filter((it) => `${it.title || ''} ${it.meta || ''} ${it.content || it.preview || ''}`.toLowerCase().includes(ql));
        if (cbSort === 'size') items.sort((x, y) => (y.tokens || 0) - (x.tokens || 0));
        else if (cbSort === 'count') items.sort((x, y) => (y.count || 1) - (x.count || 1) || (y.tokens || 0) - (x.tokens || 0));
        else items.sort((x, y) => String(x.title || '').localeCompare(String(y.title || '')));

        body = `<div class="cb-body" style="gap:6px">
          <div class="cb-tools-bar">
            <input class="cb-search" id="cbSearchApp" placeholder="按名称、参数或内容过滤…" value="${escHtmlApp(cbQ)}"/>
            <div class="seg-group">
              <button class="seg-btn ${cbSort === 'size' ? 'active' : ''}" data-cbsort="size">按大小</button>
              <button class="seg-btn ${cbSort === 'count' ? 'active' : ''}" data-cbsort="count">按次数</button>
              <button class="seg-btn ${cbSort === 'name' ? 'active' : ''}" data-cbsort="name">按名称</button>
            </div>
          </div>
          ${
            items
              .map((it) => {
                const iid = it.id || `${w.key}-${it.step_idx || it.idx}`;
                const openIt = appState.openCbItemId === iid;
                const rawT = it.content || it.preview || '';
                const lineCnt = it.lines || (rawT ? rawT.split('\n').length : 0);
                return `<div class="cb-item">
                  <div class="cb-item-hdr" data-cbitem="${escHtmlApp(iid)}">
                    <span class="dim">${openIt ? '▾' : '▸'}</span>
                    <span style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escHtmlApp(it.title || it.preview || '')}</span>
                    ${it.meta ? `<span class="ws-tag">${escHtmlApp(it.meta)}</span>` : ''}
                    <span class="mono" style="color:var(--yellow)">≈${fmtTokApp(it.tokens || 0)}</span>
                  </div>
                  ${
                    openIt
                      ? `<div class="cb-viewer">
                          <div class="cb-viewer-bar">
                            <span style="color:${w.color};font-weight:700">${escHtmlApp(w.label)}</span>
                            <span>· ${lineCnt} 行</span>
                            <div class="seg-group" style="margin-left:auto">
                              <button class="seg-btn ${cbRmode === 'raw' ? 'active' : ''}" data-cbrm="raw">原文</button>
                              <button class="seg-btn ${cbRmode === 'md' ? 'active' : ''}" data-cbrm="md">Markdown</button>
                            </div>
                            <button class="btn" data-cbcopy="${escHtmlApp(iid)}" style="padding:2px 8px;font-size:11px">复制</button>
                          </div>
                          ${cbRmode === 'raw' ? `<pre class="cb-viewer-raw">${escHtmlApp(rawT)}</pre>` : `<div class="cb-viewer-md">${renderMiniMdApp(rawT, cbQ)}</div>`}
                        </div>`
                      : ''
                  }
                </div>`;
              })
              .join('') || '<div class="dim" style="padding:8px">无匹配条目</div>'
          }
        </div>`;
      }

      return `
        <div class="cb-row ${isFocused ? 'focused' : ''}" style="border-left-color:${w.color}">
          <div class="cb-hdr" data-cb="${escHtmlApp(w.key)}">
            <span>${open ? '▾' : '▸'}</span>
            <span style="display:inline-flex;align-items:center;gap:6px">
              <span class="sq" style="background:${w.color}"></span>
              <span>${escHtmlApp(w.label)}</span>
              <span class="muted mono">${w.count} 项</span>
              ${dTok !== 0 ? `<span class="mono" style="color:${dTok > 0 ? 'var(--green)' : 'var(--cyan)'};font-size:10.5px">${dTok > 0 ? '+' : ''}${fmtTokApp(dTok)}</span>` : ''}
            </span>
            <span class="mono" style="margin-left:auto">${cbMode === 'delta' && cTok > 0 ? '+' : '≈'}${fmtTokApp(cTok)} <span class="muted">${cPct}%</span></span>
          </div>
          ${body}
        </div>`;
    })
    .join('');

  return `
    <div class="overview-row2">
      <div class="card">
        <div class="card-hdr"><span>Token 统计</span><span class="card-sub">缓存命中 ${fmtPctApp(ctx.avg_cache_hit_rate)}</span></div>
        <div class="donut-layout">
          ${tokDonut}
          <div class="donut-items">${breakdown.map((w) => `<div class="d-item"><div class="d-item-top"><span><span class="sq" style="background:${w.color}"></span>${escHtmlApp(w.label)}</span><strong class="mono">${fmtTokApp(w.tokens)}</strong></div></div>`).join('')}</div>
        </div>
      </div>
      <div class="card">
        <div class="card-hdr"><span>耗时统计</span><span class="card-sub">输出速度 ${ctx.avg_tps || 0} tok/s</span></div>
        <div class="donut-layout">
          ${timeDonut}
          <div class="donut-items">${timeParts.map((w) => `<div class="d-item"><div class="d-item-top"><span><span class="sq" style="background:${w.color}"></span>${escHtmlApp(w.label)}</span><strong class="mono">${((w.val / totalTime) * 100).toFixed(1)}% (${fmtDurApp(w.val)})</strong></div></div>`).join('')}</div>
        </div>
        <div class="seg-bar">${segBarHtml}</div>
      </div>
    </div>

    <div class="overview-row2">
      <div class="card">
        <div class="card-hdr"><span>当前上下文</span><span class="card-sub">${escHtmlApp(ctx.model || '')}</span></div>
        <div style="display:flex;justify-content:space-between;align-items:baseline">
          <span class="mono" style="font-size:20px;font-weight:700">${fmtTokApp(ctx.active_context_tokens)} <span class="muted" style="font-size:12px">/ ${fmtTokApp(ctx.target_limit || 512e3)} tokens</span></span>
          <span class="mono" style="font-size:18px;font-weight:700;color:var(--cyan)">${ctx.usage_pct || 0}% <span class="muted" style="font-size:11px">已用</span></span>
        </div>
        <div class="cb-prop-bar">${propBarHtml}</div>
        <div style="display:flex;flex-wrap:wrap;gap:8px">${catLegendHtml}</div>
        <div class="tl-bar-row" style="margin-top:4px;padding-top:8px;border-top:1px solid var(--border)">
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
            <strong style="font-size:12px">上下文时间线</strong>
            <button class="btn ${!fCat ? 'active' : ''}" id="btnAppTlOvAll" style="padding:2px 8px;font-size:11px">总览</button>
            ${fCatObj ? `<button class="btn" id="btnAppClrF" style="padding:2px 8px;font-size:11px;border-color:${fCatObj.color};color:${fCatObj.color}">● ${escHtmlApp(fCatObj.label)} ×</button>` : ''}
          </div>
          <div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap">
            <div class="seg-group">
              <button class="seg-btn ${tlOv === 'dur' ? 'active' : ''}" data-tlov="dur">耗时</button>
              <button class="seg-btn ${tlOv === 'tps' ? 'active' : ''}" data-tlov="tps">吞吐率</button>
              <button class="seg-btn ${tlOv === 'cache' ? 'active' : ''}" data-tlov="cache">缓存</button>
            </div>
            <div class="seg-group">
              <button class="seg-btn ${tlGran === 'step' ? 'active' : ''}" data-tlgran="step">步骤</button>
              <button class="seg-btn ${tlGran === 'turn' ? 'active' : ''}" data-tlgran="turn">轮次</button>
            </div>
            <div class="seg-group">
              <button class="seg-btn ${tlMode === 'total' ? 'active' : ''}" data-tlmode="total">全量</button>
              <button class="seg-btn ${tlMode === 'delta' ? 'active' : ''}" data-tlmode="delta">增量</button>
            </div>
          </div>
        </div>
        ${timelineSvg}
        ${
          pinned
            ? `<div style="background:var(--bg-sub);border:1px solid var(--border);border-radius:7px;padding:9px 11px;display:flex;flex-direction:column;gap:5px;font-size:11.5px">
                <div class="mono muted">第 ${pinned.turn_num || 1} 轮 · 步骤 #${pinned.step_index} · 实际 ${fmtTokApp(pinned.total)} · 输出 ${fmtTokApp(pinned.output_tokens)} · 缓存 ${fmtPctApp(pinned.cache_hit_rate)} · ${pinned.tps || 0} tok/s · 耗时 ${fmtDurApp(pinned.dur_s || 0)}</div>
                <div><span class="ws-tag">用户</span> ${escHtmlApp(pinned.user_prompt || '—')}</div>
                <div><span class="ws-tag">输入</span> <span class="muted">${escHtmlApp((pinned.in_tools || []).join(', ') || '无新增工具结果')}</span></div>
                <div><span class="ws-tag">回复</span> ${escHtmlApp(pinned.response_preview || (pinned.tools_called || []).join(', ') || '—')}</div>
              </div>`
            : ''
        }
      </div>

      <div class="card">
        <div class="tl-bar-row">
          <div style="display:flex;align-items:center;gap:6px">
            <span class="card-hdr" style="margin:0"><span>上下文浏览器</span></span>
            <span class="ws-tag">${appState.pinnedTurnIdx !== null && pinned ? `第 ${pinned.turn_num || 1} 轮 · #${pinned.step_index}` : '当前 · 下一次请求'}</span>
          </div>
          <div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap">
            <span class="mono muted" style="font-size:11px">估算 ≈${fmtTokApp(estTotal)} / 实际 ${fmtTokApp(pinned?.total || ctx.active_context_tokens)}</span>
            <div class="seg-group">
              <button class="seg-btn ${cbCmp === 'step' ? 'active' : ''}" data-cbcmp="step">比前步</button>
              <button class="seg-btn ${cbCmp === 'turn' ? 'active' : ''}" data-cbcmp="turn">比前轮</button>
            </div>
            <div class="seg-group">
              <button class="seg-btn ${cbMode === 'full' ? 'active' : ''}" data-cbmode="full">全量</button>
              <button class="seg-btn ${cbMode === 'delta' ? 'active' : ''}" data-cbmode="delta">增量</button>
            </div>
          </div>
        </div>
        <div class="cb-prop-bar">${propBarHtml}</div>
        <div style="display:flex;flex-direction:column;gap:7px">${browserRowsHtml || '<div class="dim" style="padding:12px">当前会话无按分类上下文明细（外部 Agent JSONL 模式）</div>'}</div>
      </div>

      ${
        (ctx.cache_drop_events || []).length
          ? `<div class="card" style="grid-column:1/-1">
              <div class="card-hdr"><span>缓存跌落归因诊断</span><span class="card-sub">${ctx.cache_drop_events.length} 次跌落</span></div>
              <div style="display:flex;flex-direction:column;gap:6px">
                ${ctx.cache_drop_events
                  .slice(0, 8)
                  .map(
                    (ev) => `
                  <div class="cdrop-row">
                    <div style="display:flex;align-items:center;gap:7px;flex-wrap:wrap" class="mono">
                      <strong>#${ev.step_index}</strong>
                      <span class="ws-tag">第 ${ev.turn_num || 1} 轮</span>
                      <span class="tpill retry">${escHtmlApp(ev.cause_label)}</span>
                      <span style="color:var(--red);font-weight:700">${fmtPctApp(ev.prev_hit_rate)} → ${fmtPctApp(ev.hit_rate)} (-${ev.drop_pct}%)</span>
                      <span class="muted" style="margin-left:auto">失效 ≈${fmtTokApp(ev.lost_cache_tokens)} tok</span>
                    </div>
                    <div>${escHtmlApp(ev.cause_detail)}</div>
                    <div class="muted" style="font-size:11px">💡 ${escHtmlApp(ev.suggestion)}</div>
                  </div>`,
                  )
                  .join('')}
              </div>
            </div>`
          : ''
      }
    </div>`;
}

function renderSessionFleetTab(data) {
  const fleet = data.fleet || { parent: null, children: [], events: [] };
  const children = fleet.children || [];
  const events = fleet.events || [];
  const totalAgents = 1 + (fleet.parent ? 1 : 0) + children.length;
  const runningAgents = (data.session?.is_running ? 1 : 0) + children.filter((c) => c.is_running).length;
  const activeEv = events.find((ev) => ev.idx === appState.selectedEventIdx) || events[0] || null;

  return `
    <div class="fleet-hero">
      <div>
        <div class="mono" style="font-size:10.5px;color:var(--purple);letter-spacing:0.08em">AGENT 网络 / 时间线</div>
        <div style="font-size:17px;font-weight:700;margin-top:2px">多 Agent 编队</div>
        <div class="muted" style="font-size:11.5px">在同一时间线上观察父子 Agent 委派、消息通讯与后台异步任务。</div>
      </div>
      <div class="fleet-hero-nums">
        <div class="fh-box"><div class="v">${totalAgents}</div><div class="k">Agent</div></div>
        <div class="fh-box"><div class="v" style="color:var(--green)">${runningAgents}</div><div class="k">运行中</div></div>
        <div class="fh-box"><div class="v">${events.filter((ev) => ev.kind === 'task').length}</div><div class="k">后台任务</div></div>
        <div class="fh-box"><div class="v" style="color:var(--purple)">${events.filter((ev) => ev.kind !== 'task').length}</div><div class="k">委派/消息</div></div>
      </div>
    </div>

    <div class="fleet-grid">
      <div class="card">
        <div class="card-hdr"><span>Agent 网络</span><span class="card-sub">点击子/父节点直接跳转</span></div>
        ${fleet.parent ? `<div class="agent-node" style="border-color:var(--yellow);cursor:pointer" data-open-session="${escHtmlApp(fleet.parent.conversation_id)}"><strong>父会话 · ${escHtmlApp(fleet.parent.title)}</strong><div class="muted mono">#${fleet.parent.step_count} 步 · 点击查看</div></div>` : ''}
        <div class="agent-node">
          <div style="display:flex;justify-content:space-between;align-items:center">
            <strong>● ${escHtmlApp(data.session.title)}</strong>
            <span class="ws-tag">当前</span>
          </div>
          <div class="mono muted" style="font-size:11px">${fmtTokApp(data.context?.cumulative_tokens || 0)} tok · ${fmtCostApp(data.context?.estimated_cost_usd || 0)}</div>
          <div class="r-bar" style="height:5px"><div class="r-fill" style="width:${Math.min(100, data.context?.usage_pct || 0)}%;background:var(--emerald)"></div></div>
          <div style="display:flex;justify-content:space-between;font-size:11px" class="mono muted"><span>#${data.stats?.total_steps || 0} 步</span><span style="color:var(--emerald)">${data.context?.usage_pct || 0}%</span></div>
        </div>
        ${children
          .map(
            (c) => `
          <div class="agent-node" style="border-color:var(--purple);cursor:pointer" data-open-session="${escHtmlApp(c.conversation_id)}">
            <div style="display:flex;justify-content:space-between"><strong>${escHtmlApp(c.title)}</strong><span class="ws-tag">${c.is_running ? '运行中' : '子Agent'}</span></div>
            <div class="mono muted" style="font-size:11px">#${c.step_count} 步 · 窗口 ${fmtTokApp(c.active_context_tokens)} (${c.usage_pct || 0}%)</div>
          </div>`,
          )
          .join('')}
        ${!children.length && !fleet.parent ? '<div class="dim" style="text-align:center;padding:12px">当前会话尚未派生子 Agent — 调用 subagent 工具委派任务时网络将自动展开</div>' : ''}
      </div>

      <div class="card">
        <div class="card-hdr"><span>事件检查</span><span class="card-sub">${events.length} 条记录</span></div>
        <div style="display:flex;flex-direction:column;gap:6px;max-height:260px;overflow-y:auto">
          ${
            events
              .map(
                (ev) => `
            <div class="l-step" style="cursor:pointer;border-left-color:${ev.kind === 'task' ? 'var(--cyan)' : 'var(--purple)'}" data-ev="${ev.idx}">
              <div style="display:flex;justify-content:space-between" class="mono muted"><span>#${ev.idx} · ${escHtmlApp(ev.actor)}</span><span>${fmtTimeApp(ev.created_ts)}</span></div>
              <div style="font-size:11.5px">${escHtmlApp(ev.summary)}</div>
            </div>`,
              )
              .join('') || '<div class="dim" style="padding:24px;text-align:center">这个编队还没有跨 Agent 或后台任务事件</div>'
          }
        </div>
        ${activeEv ? `<div class="detail-pre" style="margin-top:6px">#${activeEv.idx} [${escHtmlApp(activeEv.tool)}] ${escHtmlApp(activeEv.actor)}\n\n${escHtmlApp(activeEv.summary)}</div>` : ''}
      </div>
    </div>`;
}

function renderSessionLiveTab(data) {
  return `<div style="display:flex;flex-direction:column;gap:7px">
    ${(data.steps || [])
      .slice()
      .reverse()
      .map(
        (st) => `
      <div class="l-step cat-${escHtmlApp(st.category)}">
        <div style="display:flex;gap:8px;align-items:center" class="mono">
          <strong class="muted">#${st.idx}</strong>
          <span class="ws-tag">${escHtmlApp(st.label)}</span>
          ${st.attempt ? `<span class="tpill fail">第 ${st.attempt} 次重试</span>` : ''}
          <span class="dim" style="margin-left:auto">${fmtTimeApp(st.created_ts)}</span>
        </div>
        <div>${escHtmlApp(st.summary)}</div>
        ${st.command ? `<div class="l-code">${escHtmlApp((st.tool_name === 'run_command' ? '$ ' : '→ ') + st.command)}</div>` : ''}
      </div>`,
      )
      .join('')}
  </div>`;
}

function renderSessionActivityTab(data) {
  const cmds = data.commands?.items || [];
  const files = data.files?.items || [];
  return `
    <div style="display:flex;gap:6px">
      <button class="btn ${appState.actMode === 'commands' ? 'active' : ''}" data-amode="commands">${trApp('命令执行', 'Commands')} (${data.commands?.total || 0})</button>
      <button class="btn ${appState.actMode === 'files' ? 'active' : ''}" data-amode="files">${trApp('文件活动', 'Files')} (${data.files?.unique_files || 0})</button>
    </div>
    <div style="display:flex;flex-direction:column;gap:7px">
      ${
        appState.actMode === 'commands'
          ? cmds
              .map((cmd) => {
                const open = appState.openCmdIdx.has(cmd.idx);
                const firstLine = String(cmd.command || '').split(/\r?\n/).find((l) => l.trim()) || '';
                return `<div class="l-step cat-tool" style="cursor:pointer" data-cmdidx="${cmd.idx}">
                  <div style="display:flex;gap:8px;align-items:center" class="mono">
                    <span class="dim">${open ? '▾' : '▸'}</span>
                    <strong>#${cmd.idx}</strong>
                    <span class="ws-tag">${escHtmlApp(cmd.program)}</span>
                    ${cmd.exit_code !== null && cmd.exit_code !== undefined ? `<span class="tpill ${cmd.exit_code === 0 ? '' : 'fail'}">exit ${cmd.exit_code}</span>` : ''}
                    <span class="dim" style="margin-left:auto">${fmtDurApp(cmd.duration_s)}</span>
                  </div>
                  ${cmd.summary ? `<div style="font-size:12px;color:var(--text)">${escHtmlApp(cmd.summary)}</div>` : !open && firstLine ? `<div class="mono muted" style="font-size:11px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">$ ${escHtmlApp(firstLine)}</div>` : ''}
                  ${open ? `<div class="l-code" style="cursor:text;user-select:text">$ ${escHtmlApp(cmd.command)}</div>` : ''}
                </div>`;
              })
              .join('') || '<div class="dim" style="padding:16px">暂无命令记录</div>'
          : files
              .map((f) => {
                const open = appState.openFilePaths.has(f.path);
                const evs = Array.isArray(f.events) ? f.events : [];
                return `<div class="l-step" style="cursor:pointer" data-fpath="${escHtmlApp(f.path)}">
                  <div style="display:flex;gap:8px;align-items:center">
                    <span class="mono dim">${open ? '▾' : '▸'}</span>
                    <strong>${escHtmlApp(f.basename)}</strong>
                    <span class="mono muted" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escHtmlApp(f.short_path)}</span>
                    <span class="mono" style="margin-left:auto;white-space:nowrap"><span style="color:var(--green)">+${f.added_lines}</span> <span style="color:var(--red)">-${f.removed_lines}</span></span>
                  </div>
                  ${
                    open
                      ? `<div style="display:flex;flex-direction:column;gap:4px;margin-top:6px;padding-top:6px;border-top:1px solid var(--border)">${
                          evs.length
                            ? evs
                                .map(
                                  (ev) => `<div style="display:flex;flex-direction:column;gap:4px">
                                  <div class="mono" style="display:flex;gap:8px;align-items:center;font-size:11px;color:var(--text-muted)">
                                    <strong>#${ev.idx}</strong>
                                    <span class="ws-tag">${escHtmlApp(ev.op)}</span>
                                    <span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--text)">${escHtmlApp(ev.summary)}</span>
                                    ${ev.added_lines || ev.removed_lines ? `<span><span style="color:var(--green)">+${ev.added_lines}</span> <span style="color:var(--red)">-${ev.removed_lines}</span></span>` : ''}
                                  </div>
                                  ${renderAppDiffHunks(ev.diff_hunks)}
                                </div>`,
                                )
                                .join('')
                            : `<div class="muted" style="font-size:11px">最近触达于步骤 #${f.last_idx}</div>`
                        }</div>`
                      : ''
                  }
                </div>`;
              })
              .join('') || '<div class="dim" style="padding:16px">暂无文件改动记录</div>'
      }
    </div>`;
}

function renderSessionDetailView() {
  if (appState.loadingSession && !appState.sessionData) {
    return `<div class="wrap"><button class="btn" id="btnBackOverview" style="align-self:flex-start">← ${trApp('返回上下文洞察', 'Back to Insights')}</button><div class="loading">${trApp('正在加载会话全景数据…', 'Loading session details…')}</div></div>`;
  }
  const data = appState.sessionData;
  if (!data || !data.session) {
    return `<div class="wrap"><button class="btn" id="btnBackOverview" style="align-self:flex-start">← ${trApp('返回上下文洞察', 'Back to Insights')}</button><div class="loading">${trApp('未找到会话数据', 'Session not found')}</div></div>`;
  }

  const sess = data.session;
  const stats = data.stats || {};
  const ctx = data.context || {};
  const turnsCount = (data.user_turns || []).length;

  let bodyHtml = '';
  if (appState.subTab === 'stats') bodyHtml = renderSessionTurnsTab(data);
  else if (appState.subTab === 'context') bodyHtml = renderSessionContextTab(data);
  else if (appState.subTab === 'fleet') bodyHtml = renderSessionFleetTab(data);
  else if (appState.subTab === 'live') bodyHtml = renderSessionLiveTab(data);
  else bodyHtml = renderSessionActivityTab(data);

  return `
    <div class="wrap">
      <header class="topbar" style="padding-bottom:0">
        <div class="top-left">
          ${appState.auxWorkbench ? '' : `<button class="btn" id="btnBackOverview">← ${trApp('上下文洞察', 'Insights')}</button>`}
          ${renderSourceBadge(sess.source)}
          ${
            appState.auxWorkbench && Array.isArray(data.sessions) && data.sessions.length > 1
              ? `<select id="auxSessionSel" class="cb-sel" style="max-width:220px">${data.sessions.map((s) => `<option value="${escHtmlApp(s.conversation_id)}" ${s.conversation_id === sess.conversation_id ? 'selected' : ''}>${s.is_running ? '● ' : ''}${escHtmlApp(s.title)}</option>`).join('')}</select>`
              : `<span class="page-title">${escHtmlApp(sess.title)}</span>`
          }
          <span class="tag-pill" style="${sess.is_running ? 'color:var(--green)' : ''}">${sess.is_running ? `${trApp('● 运行中 · 静默 ', '● Running · Idle ')}${fmtDurApp(stats.silence_seconds)}` : trApp('已结束', 'Idle')}</span>
          <span class="tag-pill">#${stats.latest_step || 0} ${trApp('步', 'steps')} · ${turnsCount} ${trApp('轮', 'turns')}</span>
          ${stats.failure_count > 0 ? `<span class="tpill fail">${trApp('API 重试', 'Retries')} ${stats.failure_count}</span>` : ''}
        </div>
        <div class="top-left">
          <button class="btn" id="btnToggleLangApp">${getAppLang() === 'en' ? '中文' : 'EN'}</button>
          <button class="btn" id="btnToggleCcy" title="${trApp('切换费用币种 ($ / ¥)', 'Toggle Currency')}">${appState.ccy === 'CNY' ? '¥' : '$'}</button>
          <button class="btn" id="btnToggleThemeApp" title="${trApp('主题模式', 'Theme')}">${appState.themePref === 'dark' ? '☾' : appState.themePref === 'light' ? '☀' : '◐'}</button>
          <button class="btn" id="btnExportMdApp" title="${trApp('复制当前会话 Markdown 复盘报告（已脱敏）', 'Copy Redacted Session Markdown')}">${appState.exportDone ? trApp('✓ 已复制', '✓ Copied') : trApp('导出 MD', 'Export MD')}</button>
          <button class="btn" id="btnReloadSession">${appState.loadingSession ? trApp('刷新中…', 'Syncing…') : trApp('↻ 刷新', '↻ Refresh')}</button>
          ${appState.auxWorkbench ? `<button class="btn ${appState.upd?.has_update ? 'has-upd' : ''}" id="btnOpenUpdate">v${escHtmlApp(data.plugin_meta?.version || '3.1.0')}</button>` : ''}
        </div>
      </header>
      ${
        data.diagnostics?.items?.length
          ? `<div style="display:flex;flex-direction:column;gap:6px">${data.diagnostics.items
              .map(
                (di) => `<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:8px 12px;border-radius:8px;font-size:12px;background:${di.level === 'critical' ? 'rgba(239,68,68,0.12)' : 'rgba(234,179,8,0.11)'};border:1px solid ${di.level === 'critical' ? 'rgba(239,68,68,0.4)' : 'rgba(234,179,8,0.36)'};color:${di.level === 'critical' ? 'var(--red)' : 'var(--amber)'}"><span style="flex:1"><strong>⚠ ${escHtmlApp(di.title)}</strong>${di.suggestion ? ` · <span style="opacity:0.9">${escHtmlApp(di.suggestion)}</span>` : ''}</span>${di.copy_cmd ? `<button class="btn" data-diagcopy="${escHtmlApp(di.copy_cmd)}" style="padding:2px 8px;font-size:11px">复制 ${escHtmlApp(di.copy_cmd)}</button>` : ''}</div>`,
              )
              .join('')}</div>`
          : ''
      }

      <nav class="sub-nav">
        ${[
          ['live', `${trApp('实时流', 'Live')} (${(data.steps || []).length})`],
          ['context', `${trApp('上下文', 'Context')} (${ctx.usage_pct || 0}%)`],
          ['stats', `${trApp('统计', 'Turns')} (${turnsCount})`],
          ['fleet', trApp('编队', 'Fleet')],
          ['activity', trApp('命令 & 文件', 'Cmds & Files')],
        ]
          .map(([k, lbl]) => `<button class="sub-tab ${appState.subTab === k ? 'active' : ''}" data-stab="${k}">${lbl}</button>`)
          .join('')}
      </nav>

      ${bodyHtml}
    </div>`;
}

function renderInlineContext(data) {
  const ctx = data.context || {};
  const turns = ctx.turns || [];
  const lim = appState.inlineCtxLimit || ctx.target_limit || 512e3;
  const pinIdx =
    appState.pinnedTurnIdx !== null && appState.pinnedTurnIdx < turns.length
      ? appState.pinnedTurnIdx
      : turns.length
        ? turns.length - 1
        : null;
  const pinned = pinIdx !== null ? turns[pinIdx] : null;
  const activeTok = pinned?.total ?? ctx.active_context_tokens ?? 0;
  const usagePct = lim > 0 ? Math.round((activeTok / lim) * 1000) / 10 : 0;
  const cbMode = appState.cbMode || 'full';
  const cbSort = appState.cbSort || 'size';
  const cbRmode = appState.cbRmode || 'md';
  const cbQ = appState.cbQuery || '';
  const bCats = ctx.browser_categories?.length ? ctx.browser_categories : [];
  const catsSnap = pinned?.cats || null;
  const diffSnap = pinned?.delta_cats || null;
  const estTotal = bCats.reduce((sum, w) => sum + (catsSnap ? Number(catsSnap[w.key] || 0) : Number(w.approx_tokens || 0)), 0);

  const meterSegs = bCats
    .map((w) => {
      const val = catsSnap ? Number(catsSnap[w.key] || 0) : Number(w.approx_tokens || 0);
      const pw = lim > 0 ? Math.max(0, (val / lim) * 100) : 0;
      return `<div style="width:${pw.toFixed(2)}%;background:${w.color}" title="${escHtmlApp(w.label)}: ≈${fmtTokApp(val)}"></div>`;
    })
    .join('');

  const propSegs = bCats
    .map((w) => {
      const val = catsSnap ? Number(catsSnap[w.key] || 0) : Number(w.approx_tokens || 0);
      const pw = estTotal > 0 ? Math.max(0.6, (val / estTotal) * 100) : 0;
      return `<div class="cb-prop-seg" data-cb="${escHtmlApp(w.key)}" style="width:${pw.toFixed(2)}%;background:${w.color}" title="${escHtmlApp(w.label)}: ≈${fmtTokApp(val)}"></div>`;
    })
    .join('');

  const legendHtml = bCats
    .map((w) => {
      const val = catsSnap ? Number(catsSnap[w.key] || 0) : Number(w.approx_tokens || 0);
      const pct = activeTok > 0 ? Math.round((val / activeTok) * 100) : Math.round(w.pct || 0);
      return `<span data-cb="${escHtmlApp(w.key)}" style="cursor:pointer;display:inline-flex;align-items:center;gap:5px;font-size:11.5px"><span class="sq" style="background:${w.color}"></span><span>${escHtmlApp(w.label)}</span><strong class="mono">≈${fmtTokApp(val)}</strong><span class="muted">${pct}%</span></span>`;
    })
    .join('');

  const stepOpts =
    `<option value="latest" ${appState.pinnedTurnIdx === null ? 'selected' : ''}>当前</option>` +
    turns
      .slice()
      .reverse()
      .slice(0, 40)
      .map((pt) => {
        const origIdx = turns.indexOf(pt);
        return `<option value="${origIdx}" ${appState.pinnedTurnIdx === origIdx ? 'selected' : ''}>T${pt.turn_num || 1} · #${pt.step_index} (${fmtTokApp(pt.total)})</option>`;
      })
      .join('');

  const rowsHtml = bCats
    .map((w) => {
      const open = appState.openBrowserKeys.has(w.key);
      const tint = CAT_TINTS[w.key] || { bg: 'var(--bg-panel)', bd: 'var(--border)' };
      const cTok =
        cbMode === 'delta'
          ? diffSnap
            ? Number(diffSnap[w.key] || 0)
            : Number(w.delta_tokens || 0)
          : catsSnap
            ? Number(catsSnap[w.key] || 0)
            : Number(w.approx_tokens || 0);
      const cPct = activeTok > 0 ? Math.round((cTok / activeTok) * 100) : Math.round(w.pct || 0);
      const dTok = diffSnap ? Number(diffSnap[w.key] || 0) : Number(w.delta_tokens || 0);
      let body = '';
      if (open) {
        let items = (w.items || []).slice();
        if (pinned && appState.pinnedTurnIdx !== null && w.key !== 'tool_def') {
          items = items.filter((it) => !it.step_idx || it.step_idx <= pinned.step_index);
        }
        const ql = cbQ.trim().toLowerCase();
        if (ql) items = items.filter((it) => `${it.title || ''} ${it.meta || ''} ${it.content || it.preview || ''}`.toLowerCase().includes(ql));
        if (cbSort === 'size') items.sort((x, y) => (y.tokens || 0) - (x.tokens || 0));
        else if (cbSort === 'count') items.sort((x, y) => (y.count || 1) - (x.count || 1) || (y.tokens || 0) - (x.tokens || 0));
        else items.sort((x, y) => String(x.title || '').localeCompare(String(y.title || '')));

        body = `<div class="cb-body"><div class="cb-tools-bar"><input class="cb-search" id="cbSearchApp" placeholder="按名称、参数或内容过滤…" value="${escHtmlApp(cbQ)}"/><div class="seg-group"><button class="seg-btn ${cbSort === 'size' ? 'active' : ''}" data-cbsort="size">按大小</button><button class="seg-btn ${cbSort === 'count' ? 'active' : ''}" data-cbsort="count">按次数</button><button class="seg-btn ${cbSort === 'name' ? 'active' : ''}" data-cbsort="name">按名称</button></div></div>${
          items
            .map((it) => {
              const iid = it.id || `${w.key}-${it.step_idx || it.idx}`;
              const openIt = appState.openCbItemId === iid;
              const rawT = it.content || it.preview || '';
              const lCnt = it.lines || (rawT ? rawT.split('\n').length : 0);
              return `<div class="cb-item"><div class="cb-item-hdr" data-cbitem="${escHtmlApp(iid)}"><span class="dim">${openIt ? '▾' : '▸'}</span><span style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escHtmlApp(it.title || it.preview || '')}</span>${it.meta ? `<span class="ws-tag">${escHtmlApp(it.meta)}</span>` : ''}<span class="mono" style="color:var(--yellow)">≈${fmtTokApp(it.tokens || 0)}</span></div>${
                openIt
                  ? `<div class="cb-viewer"><div class="cb-viewer-bar"><span style="color:${w.color};font-weight:700">${escHtmlApp(w.label)}</span><span>· ${lCnt} 行</span><div class="seg-group" style="margin-left:auto"><button class="seg-btn ${cbRmode === 'raw' ? 'active' : ''}" data-cbrm="raw">原文</button><button class="seg-btn ${cbRmode === 'md' ? 'active' : ''}" data-cbrm="md">Markdown</button></div><button class="btn" data-cbcopy="${escHtmlApp(iid)}" style="padding:2px 8px;font-size:11px">复制</button></div>${cbRmode === 'raw' ? `<pre class="cb-viewer-raw">${escHtmlApp(rawT)}</pre>` : `<div class="cb-viewer-md">${renderMiniMdApp(rawT, cbQ)}</div>`}</div>`
                  : ''
              }</div>`;
            })
            .join('') || '<div class="dim" style="padding:8px">无匹配条目</div>'
        }</div>`;
      }
      return `<div class="cb-row-tint" style="--row-bg:${tint.bg};--row-bd:${tint.bd}"><div class="cb-hdr" data-cb="${escHtmlApp(w.key)}"><span class="muted">${open ? '▾' : '▸'}</span><span class="sq" style="background:${w.color}"></span><strong>${escHtmlApp(w.label)}</strong><span class="muted mono">${w.count} 项</span>${dTok > 0 ? `<span class="delta-pill">+${fmtTokApp(dTok)}</span>` : ''}<span class="mono" style="margin-left:auto">≈${fmtTokApp(cTok)}</span><span class="mono muted" style="width:36px;text-align:right">${cPct}%</span></div>${body}</div>`;
    })
    .join('');

  return `<div class="inline-wrap ${data._surface === 'aux_context' ? 'aux-full' : ''}">
    <div class="inline-hdr">
      <span class="inline-title">上下文</span>
      <span class="inline-sub">${escHtmlApp(data.session?.title || '当前会话')}</span>
      <div class="seg-group">${[[2e5, '200K'], [512e3, '512K'], [1e6, '1M']].map(([lv, lb]) => `<button class="seg-btn ${lim === lv ? 'active' : ''}" data-inlim="${lv}" style="padding:2px 7px;font-size:10.5px">${lb}</button>`).join('')}</div>
      <button class="btn" id="btnInlineRefresh" style="padding:2px 8px;font-size:11px">${appState.inlineLoading ? '刷新中…' : '↻'}</button>
    </div>
    <div class="card">
      <div class="card-hdr"><span>◔ 当前上下文</span><span class="card-sub">${escHtmlApp(ctx.model || '未识别模型')} · 缓存 ${fmtPctApp(ctx.avg_cache_hit_rate)}</span></div>
      <div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px">
        <span class="mono" style="font-size:19px;font-weight:700">${fmtTokApp(activeTok)} <span class="muted" style="font-size:12px">/ ${fmtTokApp(lim)} tokens</span></span>
        <span class="mono" style="font-size:17px;font-weight:700;color:${usagePct >= 80 ? 'var(--red)' : usagePct >= 60 ? 'var(--yellow)' : 'var(--text)'}">${usagePct}% <span class="muted" style="font-size:11.5px;font-weight:500">上下文已用</span></span>
      </div>
      <div class="ctx-meter-track">${meterSegs}<div class="ctx-meter-hatch" title="80%-100% 自动压缩预警区"></div></div>
      <div style="display:flex;flex-wrap:wrap;gap:10px;padding-top:2px">${legendHtml}</div>
    </div>
    <div class="card">
      <div class="tl-bar-row">
        <div style="display:flex;align-items:center;gap:8px"><strong style="font-size:12.5px">上下文浏览器</strong><span class="ws-tag">${appState.pinnedTurnIdx !== null && pinned ? `第 ${pinned.turn_num || 1} 轮 · #${pinned.step_index}` : '当前 · 下一次请求'}</span></div>
        <div style="display:flex;align-items:center;gap:6px"><select id="inlineStepSel" class="cb-sel">${stepOpts}</select><div class="seg-group"><button class="seg-btn ${cbMode === 'full' ? 'active' : ''}" data-cbmode="full">全量</button><button class="seg-btn ${cbMode === 'delta' ? 'active' : ''}" data-cbmode="delta">增量</button></div></div>
      </div>
      <div style="display:flex;align-items:center;justify-content:space-between;font-size:11.5px">
        <span class="muted">${appState.pinnedTurnIdx !== null && pinned ? `步骤 #${pinned.step_index} · 输出 ${fmtTokApp(pinned.output_tokens)} · 缓存 ${fmtPctApp(pinned.cache_hit_rate)}` : '点击下方分类展开检视详情'}</span>
        <span class="mono muted">估算合计 ≈ ${fmtTokApp(estTotal)} &nbsp;实际 <strong style="color:var(--text)">${fmtTokApp(activeTok)}</strong></span>
      </div>
      <div class="cb-prop-bar">${propSegs}</div>
      <div style="display:flex;flex-direction:column;gap:6px">${rowsHtml}</div>
    </div>
  </div>`;
}

function buildAppMarkdown(data) {
  if (!data || !data.session) return '';
  const sess = data.session;
  const stats = data.stats || {};
  const ctx = data.context || {};
  const ts = ctx.timing_summary || {};
  const mask = (v) =>
    String(v ?? '')
      .replace(/\/Users\/[^/\s"'`]+/g, '/Users/<user>')
      .replace(/\/home\/[^/\s"'`]+/g, '/home/<user>')
      .replace(/[A-Za-z]:\\Users\\[^\\\s"'`]+/g, 'C:\\Users\\<user>')
      .replace(/\b(Bearer\s+)[A-Za-z0-9._~+/=-]{12,}/gi, '$1<redacted>')
      .replace(/\b(sk-[A-Za-z0-9_-]{12,}|AIza[0-9A-Za-z_-]{20,}|gh[pousr]_[A-Za-z0-9_]{16,}|AKIA[0-9A-Z]{16})\b/g, '<redacted-key>');

  const lines = [
    '# AGY Context 会话复盘报告',
    '',
    `- **标题**：${mask(sess.title)}`,
    `- **ID**：\`${sess.conversation_id}\` | **来源**：\`${sess.source || 'antigravity'}\` | **模型**：\`${ctx.model || 'unknown'}\``,
    '',
    '## 核心指标',
    '',
    `- 步骤 / 轮次：${stats.total_steps || 0} / ${(data.user_turns || []).length}`,
    `- 上下文窗口：${ctx.usage_pct || 0}% (${fmtTokApp(ctx.active_context_tokens)} / ${fmtTokApp(ctx.target_limit || 512e3)})`,
    `- 累计 Token / 缓存命中 / 费用：${fmtTokApp(ctx.cumulative_tokens)} / ${fmtPctApp(ctx.avg_cache_hit_rate)} / ${fmtCostApp(ctx.estimated_cost_usd)}`,
    `- 耗时拆解：等待 ${fmtDurApp(ts.wait_s)} / 生成 ${fmtDurApp(ts.gen_s)} / 工具 ${fmtDurApp(ts.tool_s)} / 重试 ${fmtDurApp(ts.retry_s)}`,
    '',
  ];

  const drops = ctx.cache_drop_events || [];
  if (drops.length) {
    lines.push('## 缓存跌落归因', '');
    for (const d of drops.slice(0, 10)) {
      lines.push(`- **#${d.step_index} (${d.cause_label})**：${fmtPctApp(d.prev_hit_rate)} -> ${fmtPctApp(d.hit_rate)} (失效 ~${fmtTokApp(d.lost_cache_tokens)}) - ${mask(d.cause_detail)}`);
    }
    lines.push('');
  }

  const files = (data.files?.items || []).slice(0, 20);
  if (files.length) {
    lines.push('## 涉及文件', '');
    for (const f of files) {
      lines.push(`- \`${mask(f.short_path || f.path)}\` (+${f.added_lines || 0}/-${f.removed_lines || 0}) #${f.last_idx}`);
    }
    lines.push('');
  }
  return lines.join('\n');
}

function renderUpdModal() {
  if (!appState.updModalOpen) return '';
  const u = appState.upd || {};
  const cur = u.current_version || appState.sessionData?.plugin_meta?.version || appState.analytics?.plugin_meta?.version || '3.1.0';
  const lat = u.latest_version ? `v${u.latest_version}` : appState.updBusy ? '检查中…' : '未检查';
  const cls = appState.updErr ? 'err' : appState.updMsg ? 'ok' : '';
  const txt =
    appState.updErr ||
    appState.updMsg ||
    '默认仅在手动点击时连接 GitHub Releases，下载前强制校验 SHA-256 并在失败时自动回滚。';
  const canApply = Boolean(u.has_update && u.can_auto_apply && !appState.updBusy);
  const relUrl = u.releases_url || appState.analytics?.plugin_meta?.releases_url || 'https://github.com/moxi9997/agy-context/releases';

  return `<div class="upd-backdrop" id="updBackdrop"><div class="upd-modal"><div style="display:flex;align-items:center;justify-content:space-between"><strong>AGY Context 在线更新</strong><button class="btn" id="btnCloseUpd">×</button></div><div class="upd-ver-grid"><div class="upd-ver-box"><span class="k">当前版本</span><span class="v">v${escHtmlApp(cur)}</span></div><div class="upd-ver-box"><span class="k">远程最新版本</span><span class="v">${escHtmlApp(lat)}</span></div></div><div class="upd-status ${cls}">${escHtmlApp(txt)}</div>${u.notes ? `<div class="upd-notes">${escHtmlApp(u.notes)}</div>` : ''}<div style="display:flex;gap:8px;align-items:center;justify-content:flex-end"><a href="${escHtmlApp(relUrl)}" target="_blank" rel="noreferrer" style="margin-right:auto;color:var(--cyan);font-size:12px;text-decoration:none">Releases ↗</a><button class="btn" id="btnDoCheckUpd" ${appState.updBusy ? 'disabled' : ''}>检查更新</button><button class="btn ${canApply ? 'has-upd' : ''}" id="btnDoApplyUpd" ${canApply ? '' : 'disabled'}>一键更新</button></div></div></div>`;
}

async function doCheckUpdApp() {
  if (appState.updBusy) return;
  appState.updBusy = true;
  appState.updErr = '';
  appState.updMsg = '正在连接 GitHub Releases 检查最新版本…';
  renderApp();
  try {
    const r = await mcpClient.callServerTool({ name: 'check_update', arguments: {} });
    const d = r?.structuredContent;
    if (d?.ok) {
      appState.upd = d;
      appState.updMsg = d.has_update
        ? `发现新版本 v${d.latest_version}（当前 v${d.current_version}），点击「一键更新」自动校验并覆盖安装。`
        : `当前已是最新版本 v${d.current_version}。`;
    } else {
      appState.updErr = d?.error || '检查更新失败';
    }
  } catch (err) {
    appState.updErr = `检查更新异常: ${err?.message || err}`;
  }
  appState.updBusy = false;
  renderApp();
}

async function doApplyUpdApp() {
  if (appState.updBusy) return;
  appState.updBusy = true;
  appState.updErr = '';
  appState.updMsg = '正在下载更新包并校验 SHA-256 完整性…';
  renderApp();
  try {
    const r = await mcpClient.callServerTool({ name: 'apply_update', arguments: {} });
    const d = r?.structuredContent;
    if (d?.ok && d?.updated) {
      appState.upd = { ...(appState.upd || {}), current_version: d.to_version, has_update: false };
      if (appState.analytics?.plugin_meta) appState.analytics.plugin_meta.version = d.to_version;
      appState.updMsg = `已成功更新至 v${d.to_version}（共 ${d.files_count} 个文件校验通过）。${d.mcp_reload_needed ? '请在插件页关闭再重新开启 AGY Context 完成重载。' : '重新打开仪表板即可生效。'}`;
    } else if (d?.ok) {
      appState.updMsg = d.message || '当前已是最新版本';
    } else {
      appState.updErr = d?.error || '更新失败';
    }
  } catch (err) {
    appState.updErr = `更新异常: ${err?.message || err}`;
  }
  appState.updBusy = false;
  renderApp();
}
