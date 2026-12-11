    function renderTurnGanttHtml(ut, selectedSubKey) {
      const subs = Array.isArray(ut?.substeps) ? ut.substeps : [];
      if (!subs.length) return '';
      const isOpen = state.openGanttTurns.has(ut.turn_num);
      const calcSpan = subs.reduce((mx, sb, idx) => {
        const off = Number.isFinite(Number(sb.offset_s)) ? Number(sb.offset_s) : idx * 0.5;
        const end = Number.isFinite(Number(sb.end_s)) ? Number(sb.end_s) : (off + Math.max(0.05, Number(sb.total_s || 0)));
        return Math.max(mx, end);
      }, 0);
      const span = Math.max(0.2, Number(ut.span_s || 0), calcSpan);
      let bodyHtml = '';
      if (isOpen) {
        const rows = subs.map((sb, idx) => {
          const sk = `${ut.turn_num}:${sb.sub_num}`;
          const isSel = selectedSubKey === sk;
          const off = Number.isFinite(Number(sb.offset_s)) ? Number(sb.offset_s) : 0;
          const dur = Math.max(0.05, Number(sb.total_s || 0));
          const leftPct = Math.min(96, Math.max(0, (off / span) * 100));
          const widthPct = Math.min(100 - leftPct, Math.max(2.5, (dur / span) * 100));
          const w = Number(sb.wait_s || 0);
          const g = Number(sb.gen_s || 0);
          const t = Number(sb.tool_s || 0);
          const r = Number(sb.retry_s || 0);
          const segTot = Math.max(0.01, w + g + t + r);
          const tip = `#${sb.sub_num} ${sb.action_summary || ''} | +${fmtPreciseDur(off)} · ${fmtPreciseDur(dur)} (TTFT ${fmtPreciseDur(w)}, Gen ${fmtPreciseDur(g)}, Tool ${fmtPreciseDur(t)}${r > 0 ? `, Retry ${fmtPreciseDur(r)}` : ''})`;
          return `
            <div class="gantt-row${isSel ? ' selected' : ''}" data-tinsp-sub="${esc(sk)}" title="${esc(tip)}">
              <span class="gantt-lbl">#${sb.sub_num} ${esc((sb.tools?.[0]?.name || sb.action_summary || 'step').slice(0, 10))}</span>
              <div class="gantt-track">
                <div class="gantt-bar" style="left:${leftPct.toFixed(1)}%;width:${widthPct.toFixed(1)}%">
                  <div style="width:${(w / segTot * 100).toFixed(1)}%;background:#3b82f6"></div>
                  <div style="width:${(g / segTot * 100).toFixed(1)}%;background:#22d3ee"></div>
                  <div style="width:${(t / segTot * 100).toFixed(1)}%;background:#f59e0b"></div>
                  <div style="width:${(r / segTot * 100).toFixed(1)}%;background:#ef4444"></div>
                </div>
              </div>
              <span class="gantt-dur">${fmtPreciseDur(sb.total_s)}</span>
            </div>`;
        }).join('');
        bodyHtml = `
          <div class="gantt-wrap">
            <div class="gantt-ruler">
              <span>0s</span>
              <span>${fmtPreciseDur(span * 0.5)}</span>
              <span>${fmtPreciseDur(span)}</span>
            </div>
            ${rows}
            <div class="gantt-legend">
              <span><span class="dot" style="display:inline-block;background:#3b82f6;margin-right:3px"></span>${tr('首字等待', 'TTFT')}</span>
              <span><span class="dot" style="display:inline-block;background:#22d3ee;margin-right:3px"></span>${tr('模型生成', 'Gen')}</span>
              <span><span class="dot" style="display:inline-block;background:#f59e0b;margin-right:3px"></span>${tr('工具执行', 'Tools')}</span>
              <span><span class="dot" style="display:inline-block;background:#ef4444;margin-right:3px"></span>${tr('重试等待', 'Retry')}</span>
            </div>
          </div>`;
      }
      return `
        <div class="insp-section">
          <div class="insp-sec-hdr" data-toggle-gantt="${ut.turn_num}" style="cursor:pointer;user-select:none" title="${isOpen ? tr('点击收起甘特时间轴', 'Collapse Gantt waterfall') : tr('点击展开甘特时间轴', 'Expand Gantt waterfall')}">
            <span><span style="color:var(--text-dim);margin-right:4px">${isOpen ? '▾' : '▸'}</span>${tr('甘特时间轴 (Waterfall)', 'Gantt Waterfall')}</span>
            <span style="font-family:var(--mono);font-size:10px;color:var(--text-dim)">${subs.length} ${tr('步', 'steps')} · ${fmtPreciseDur(span)} · <span style="color:var(--cyan)">${isOpen ? tr('收起', 'Hide') : tr('展开', 'Show')}</span></span>
          </div>
          ${bodyHtml}
        </div>`;
    }

    function renderTurnsInspector(list) {
      const pane = $('turnsInspector');
      if (!pane) return;
      const items = Array.isArray(list) ? list : [];
      if (!items.length) {
        pane.innerHTML = `
          <div class="insp-inner">
            <div class="empty-state">
              <div class="empty-icon">▤</div>
              <div class="empty-title">轮次与步骤检查器</div>
              <div class="empty-desc">选择左侧任意轮次或子步骤，查看耗时构成、回答、思考与工具调用详情。</div>
            </div>
          </div>`;
        return;
      }

      let pos = items.findIndex((u) => u.turn_num === state.selectedTurnNum);
      if (pos < 0) pos = 0;
      const ut = items[pos];
      state.selectedTurnNum = ut.turn_num;

      const subs = Array.isArray(ut.substeps) ? ut.substeps : [];
      let selSub = null;
      if (state.selectedSubKey) {
        selSub = subs.find((sb) => `${ut.turn_num}:${sb.sub_num}` === state.selectedSubKey) || null;
      }

      elTurnsBody.querySelectorAll('.tcard.selected').forEach((el) => el.classList.remove('selected'));
      elTurnsBody.querySelectorAll('.substep-item.selected').forEach((el) => el.classList.remove('selected'));
      const activeCard = elTurnsBody.querySelector(`.tcard[data-turn-card="${ut.turn_num}"]`);
      if (activeCard) activeCard.classList.add('selected');
      if (selSub) {
        const activeSub = elTurnsBody.querySelector(`.substep-item[data-subkey="${ut.turn_num}:${selSub.sub_num}"]`);
        if (activeSub) activeSub.classList.add('selected');
      }

      const target = selSub || ut;
      const w = Number(target.wait_s || 0);
      const g = Number(target.gen_s || 0);
      const t = Number(target.tool_s || 0);
      const r = Number(target.retry_s || 0);
      const tot = Math.max(0.01, w + g + t + r);

      const subChipsHtml = subs.length ? `
        <div style="display:flex;flex-wrap:wrap;gap:4px">
          <button class="chip ${!selSub ? 'active' : ''}" data-tinsp-sub="">${tr('本轮总览', 'Turn Overview')} (${subs.length} ${tr('步', 'steps')})</button>
          ${subs.map((sb) => {
            const sk = `${ut.turn_num}:${sb.sub_num}`;
            const act = state.selectedSubKey === sk ? ' active' : '';
            const hasErr = sb.errors && sb.errors.length ? ' style="border-color:var(--red-border);color:var(--red)"' : '';
            return `<button class="chip${act}" data-tinsp-sub="${esc(sk)}"${hasErr}>${tr(`第 ${sb.sub_num} 步`, `Step ${sb.sub_num}`)} · ${fmtPreciseDur(sb.total_s)}</button>`;
          }).join('')}
        </div>` : '';

      const detailSubs = selSub ? [selSub] : subs;
      const detailBlocksHtml = detailSubs.map((sb) => {
        const hasAny = sb.errors?.length || sb.reply_text || sb.thought_text || sb.tools?.length;
        if (!hasAny) return '';
        return `
          <div class="insp-section">
              <div class="insp-sec-hdr">
                <span>${tr(`第 ${sb.sub_num} 步`, `Step ${sb.sub_num}`)} · ${esc(sb.action_summary || tr('模型执行', 'Model Execution'))}</span>
                <span style="font-family:var(--mono);font-size:10px;color:var(--text-dim)">${fmtMsStamp(sb.ts_ms)} · ${fmtPreciseDur(sb.total_s)}</span>
              </div>
              ${sb.errors?.length ? `<div style="color:var(--err-fg);font-family:var(--mono);font-size:11px;background:var(--red-bg);border:1px solid var(--red-border);border-radius:5px;padding:6px 8px">✕ ${tr('重试', 'Retry')}：${sb.errors.map(esc).join(' | ')}</div>` : ''}
              ${sb.reply_text ? `
                <div>
                  <div class="insp-sec-hdr" style="margin-bottom:4px">
                    <span style="font-size:10.5px;color:var(--text-dim)">${tr('模型回答', 'Model Response')} · ${sb.reply_chars || sb.reply_text.length} ${tr('字符', 'chars')}</span>
                    <button class="chip" data-tinsp-copy="reply:${sb.sub_num}">${tr('复制回答', 'Copy Reply')}</button>
                  </div>
                  <pre class="insp-pre" style="max-height:240px">${esc(sb.reply_text)}</pre>
                </div>` : ''}
              ${sb.thought_text ? `
                <div>
                  <div style="font-size:10.5px;color:var(--text-dim);margin-bottom:4px">${tr('思考摘要', 'Reasoning Summary')}</div>
                  <pre class="insp-pre" style="max-height:180px;color:var(--text-muted)">${esc(sb.thought_text)}</pre>
                </div>` : ''}
              ${sb.tools?.length ? `
                <div style="display:flex;flex-direction:column;gap:4px">
                  <div style="font-size:10.5px;color:var(--text-dim)">${tr('工具调用', 'Tool Calls')} (${sb.tools.length})</div>
                ${sb.tools.map((tl) => `
                  <div class="insp-code" style="padding:6px 9px;font-size:11px">#${tl.idx} [${esc(tl.name)}] ${esc(tl.command || tl.summary)} ${tl.exit_code !== null && tl.exit_code !== undefined ? `(exit ${tl.exit_code})` : ''} · ${fmtPreciseDur(tl.dur_s)}</div>
                `).join('')}
              </div>` : ''}
          </div>`;
      }).filter(Boolean).join('');

      pane.innerHTML = `
        <div class="insp-inner">
          <div class="insp-hdr">
            <span class="step-idx" style="font-size:13px;color:var(--fg)">${tr(`第 ${ut.turn_num} 轮`, `Turn #${ut.turn_num}`)}${selSub ? ` · ${tr(`第 ${selSub.sub_num} 步`, `Step ${selSub.sub_num}`)}` : ''}</span>
            <span style="font-family:var(--mono);font-size:11px;color:var(--cyan)">${selSub ? fmtMsStamp(selSub.ts_ms) : fmtTime(ut.created_ts)}</span>
            ${ut.retry_count > 0 ? `<span class="badge" style="background:var(--retry-bg);color:var(--retry-fg)">${tr(`重试 ${ut.retry_count} 次`, `${ut.retry_count} retries`)}</span>` : ''}
            <div class="insp-nav">
              <button class="icon-btn" id="turnInspPrev" ${pos <= 0 ? 'disabled style="opacity:.4;cursor:not-allowed"' : ''}>↑ ${tr('上一轮', 'Prev')}</button>
              <button class="icon-btn" id="turnInspNext" ${pos >= items.length - 1 ? 'disabled style="opacity:.4;cursor:not-allowed"' : ''}>↓ ${tr('下一轮', 'Next')}</button>
            </div>
          </div>

          <div class="insp-section">
            <div class="insp-sec-hdr">
              <span>${tr('耗时拆解', 'Timing Breakdown')}</span>
              <strong style="font-family:var(--mono);color:var(--fg)">${tr('总计', 'Total')} ${fmtPreciseDur(target.total_s)}</strong>
            </div>
            <div class="stack-bar" style="height:8px">
              <div class="stack-seg" style="width:${(w / tot * 100).toFixed(1)}%;background:#3b82f6" title="${tr('首Token等待', 'TTFT Wait')}"></div>
              <div class="stack-seg" style="width:${(g / tot * 100).toFixed(1)}%;background:#22d3ee" title="${tr('模型生成', 'Generation')}"></div>
              <div class="stack-seg" style="width:${(t / tot * 100).toFixed(1)}%;background:#f59e0b" title="${tr('工具执行', 'Tool Exec')}"></div>
              <div class="stack-seg" style="width:${(r / tot * 100).toFixed(1)}%;background:#ef4444" title="${tr('重试等待', 'Retry Wait')}"></div>
            </div>
            <div class="insp-meta-grid">
              <div class="insp-kv"><span class="k" style="color:var(--blue)">${tr('首 Token 等待', 'TTFT Wait')}</span><span class="v">${fmtPreciseDur(w)}</span></div>
              <div class="insp-kv"><span class="k" style="color:var(--cyan)">${tr('模型生成', 'Generation')}</span><span class="v">${fmtPreciseDur(g)}</span></div>
              <div class="insp-kv"><span class="k" style="color:var(--yellow)">${tr('工具执行', 'Tool Exec')}</span><span class="v">${fmtPreciseDur(t)}</span></div>
              <div class="insp-kv"><span class="k" style="color:${r > 0 ? 'var(--red)' : 'var(--text-dim)'}">${tr('重试损耗', 'Retry Overhead')}</span><span class="v" style="${r > 0 ? 'color:var(--red)' : ''}">${fmtPreciseDur(r)}</span></div>
            </div>
          </div>

          <div class="insp-meta-grid">
            <div class="insp-kv"><span class="k">${tr('上下文 Token', 'Context Tokens')}</span><span class="v">${target.context_tokens ? fmtNum(target.context_tokens) : '—'}</span></div>
            <div class="insp-kv"><span class="k">${tr('输出 Token', 'Output Tokens')}</span><span class="v">${target.output_tokens ? fmtNum(target.output_tokens) : '—'}</span></div>
            <div class="insp-kv"><span class="k">${tr('缓存命中率', 'Cache Hit')}</span><span class="v" style="color:var(--green)">${target.context_tokens ? fmtPct(target.cache_hit_rate) : '—'}</span></div>
            <div class="insp-kv"><span class="k">${tr('输出速度', 'Speed')}</span><span class="v">${target.tps ? target.tps + ' tok/s' : '—'}</span></div>
          </div>

          <div class="insp-section">
            <div class="insp-sec-hdr">
              <span>${tr('触发提示词', 'User Prompt')}</span>
              <button class="chip" id="turnInspCopyTrig">${tr('复制', 'Copy')}</button>
            </div>
            <div class="step-summary" style="font-size:12px;line-height:1.55;user-select:text">${esc(ut.trigger || '—')}</div>
          </div>

          ${renderTurnGanttHtml(ut, state.selectedSubKey)}
          ${subChipsHtml}
          ${detailBlocksHtml || `<div class="insp-section"><div style="font-size:11.5px;color:var(--text-dim)">${esc(ut.reply_preview || '本轮无额外子步骤详情')}</div></div>`}
        </div>
      `;

      const prevBtn = $('turnInspPrev');
      if (prevBtn && pos > 0) {
        prevBtn.addEventListener('click', () => {
          state.selectedTurnNum = items[pos - 1].turn_num;
          state.selectedSubKey = null;
          renderTurnsInspector(items);
          const row = elTurnsBody.querySelector(`.tcard[data-turn-card="${state.selectedTurnNum}"]`);
          if (row) row.scrollIntoView({ block: 'nearest' });
        });
      }
      const nextBtn = $('turnInspNext');
      if (nextBtn && pos < items.length - 1) {
        nextBtn.addEventListener('click', () => {
          state.selectedTurnNum = items[pos + 1].turn_num;
          state.selectedSubKey = null;
          renderTurnsInspector(items);
          const row = elTurnsBody.querySelector(`.tcard[data-turn-card="${state.selectedTurnNum}"]`);
          if (row) row.scrollIntoView({ block: 'nearest' });
        });
      }
      const copyTrig = $('turnInspCopyTrig');
      if (copyTrig) {
        copyTrig.addEventListener('click', () => navigator.clipboard?.writeText(ut.trigger || '').then(() => showToast('已复制触发提示词')).catch(() => {}));
      }
      pane.querySelectorAll('[data-toggle-gantt]').forEach((hdr) => {
        hdr.addEventListener('click', (ev) => {
          ev.stopPropagation();
          const n = Number(hdr.dataset.toggleGantt);
          const topBefore = pane.scrollTop;
          if (state.openGanttTurns.has(n)) state.openGanttTurns.delete(n);
          else state.openGanttTurns.add(n);
          renderTurnsInspector(items);
          pane.scrollTop = topBefore;
        });
      });
      pane.querySelectorAll('[data-tinsp-sub]').forEach((btn) => {
        btn.addEventListener('click', () => {
          state.selectedSubKey = btn.dataset.tinspSub || null;
          renderTurnsInspector(items);
        });
      });
      pane.querySelectorAll('[data-tinsp-copy]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const [, subNumStr] = String(btn.dataset.tinspCopy || '').split(':');
          const found = subs.find((s) => String(s.sub_num) === subNumStr);
          if (found?.reply_text) {
            copyWithFeedback(found.reply_text, btn, tr('已复制模型回答', 'Copied response'));
          }
        });
      });
    }

    function renderTurns(data, force = false, anchorSpec = null) {
      const uts = data?.user_turns || [];
      const sig = `${data?.active ? 1 : 0}|${data?.session?.conversation_id || ''}|${data?.stats?.latest_step ?? -1}|${uts.length}|${state.turnsOrder}|${state.turnsQuery}|${Array.from(state.openTurns).join(',')}|${Array.from(state.openSubsteps).join(',')}|${Array.from(state.openGanttTurns).join(',')}`;
      if (!force && sig === state.lastTurnsSig) return;
      state.lastTurnsSig = sig;

      if (!data?.active || !uts.length) {
        elTurnsBody.classList.remove('has-split');
        state.turnsListCache = [];
        elTurnsBody.innerHTML = `<div class="empty-state"><div class="empty-icon">▤</div><div class="empty-title">暂无轮次统计记录</div></div>`;
        return;
      }
      if (!state._turnsInitDone && uts.length) {
        state._turnsInitDone = true;
        state.openTurns.add(uts[uts.length - 1].turn_num);
      }

      const q = state.turnsQuery.trim().toLowerCase();
      let list = state.turnsOrder === 'desc' ? uts.slice().reverse() : uts.slice();
      if (q) {
        list = list.filter((u) => {
          const tstr = (u.tools || []).map((x) => x[0]).join(' ');
          return `${u.turn_num} ${u.trigger} ${tstr} ${u.reply_preview || ''}`.toLowerCase().includes(q);
        });
      }

      state.turnsListCache = list;
      const turnsCntEl = $('turnsSearchCnt');
      if (turnsCntEl) {
        turnsCntEl.style.display = q ? 'inline-flex' : 'none';
        if (q) turnsCntEl.textContent = `${list.length}/${uts.length}`;
      }
      if (list.length && (state.selectedTurnNum === null || !list.some((u) => u.turn_num === state.selectedTurnNum))) {
        state.selectedTurnNum = list[0].turn_num;
        state.selectedSubKey = null;
      }

      const avgDur = uts.reduce((a, u) => a + Number(u.total_s || 0), 0) / Math.max(1, uts.length);
      const validCache = uts.filter((u) => u.context_tokens > 0);
      const avgCache = validCache.length ? validCache.reduce((a, u) => a + Number(u.cache_hit_rate || 0), 0) / validCache.length : 0;
      const validTps = uts.filter((u) => u.tps > 0);
      const avgTps = validTps.length ? Math.round(validTps.reduce((a, u) => a + Number(u.tps || 0), 0) / validTps.length) : 0;
      const totalRetries = uts.reduce((a, u) => a + Number(u.retry_count || 0), 0);

      const toolColor = { run_command: '#3b82f6', edit_file: '#f59e0b', write_file: '#22c55e', read_file: '#38bdf8', search_web: '#a855f7' };
      const drawSegBar = (w, g, t, r) => {
        const tot = Math.max(0.01, (w || 0) + (g || 0) + (t || 0) + (r || 0));
        return `<div class="dur-seg" title="首Token等待 ${fmtPreciseDur(w)} | 生成 ${fmtPreciseDur(g)} | 工具 ${fmtPreciseDur(t)} | 重试 ${fmtPreciseDur(r)}">
          <div style="width:${((w||0)/tot*100).toFixed(1)}%;background:#3b82f6"></div>
          <div style="width:${((g||0)/tot*100).toFixed(1)}%;background:#22d3ee"></div>
          <div style="width:${((t||0)/tot*100).toFixed(1)}%;background:#f59e0b"></div>
          <div style="width:${((r||0)/tot*100).toFixed(1)}%;background:#ef4444"></div>
        </div>`;
      };

      const cardsHtml = list.map((ut) => {
        const isOpen = state.openTurns.has(ut.turn_num);
        const isSel = ut.turn_num === state.selectedTurnNum;
        const pills = [
          ut.failed_tools > 0 ? `<span class="badge badge-error">失败 ${ut.failed_tools}</span>` : '',
          ...(ut.tools || []).map(([tn, c]) => `<span class="badge-meta"><span class="dot" style="display:inline-block;background:${toolColor[tn]||'#94a3b8'};border-radius:50%;margin-right:3px"></span>${esc(tn)} ×${c}</span>`),
          ut.output_chars > 0 ? `<span class="badge-meta">→ ${fmtNum(ut.output_chars)} 字符</span>` : '',
        ].join(' ');

        let subsHtml = '';
        if (isOpen && Array.isArray(ut.substeps)) {
          const narrowGantt = (!document.documentElement.classList.contains('layout-wide') && ut.substeps.length > 1)
            ? `<div style="padding:4px 8px 0">${renderTurnGanttHtml(ut, state.selectedSubKey)}</div>`
            : '';
          subsHtml = `${narrowGantt}<div class="substep-list">${ut.substeps.map((sb) => {
            const skey = `${ut.turn_num}:${sb.sub_num}`;
            const dOpen = state.openSubsteps.has(skey);
            const subSel = state.selectedSubKey === skey;
            const detHtml = dOpen ? `
              <div class="substep-detail">
                ${sb.errors?.length ? `<div style="color:var(--err-fg);font-family:var(--mono);font-size:10.5px">✕ 重试：${sb.errors.map(esc).join(' | ')}</div>` : ''}
                ${sb.reply_text ? `<div><div style="font-size:10px;color:var(--text-dim);margin-bottom:2px">回答 · ${sb.reply_chars} 字符</div><div class="substep-pre">${esc(sb.reply_text)}</div></div>` : ''}
                ${sb.thought_text ? `<div><div style="font-size:10px;color:var(--text-dim);margin-bottom:2px">思考摘要</div><div class="substep-pre" style="color:var(--text-muted)">${esc(sb.thought_text)}</div></div>` : ''}
                ${sb.tools?.length ? `<div style="display:flex;flex-direction:column;gap:3px">${sb.tools.map((t) => `
                  <div class="step-cmd" style="max-height:90px">#${t.idx} [${esc(t.name)}] ${esc(t.command || t.summary)} ${t.exit_code !== null && t.exit_code !== undefined ? `(exit ${t.exit_code})` : ''} · ${fmtPreciseDur(t.dur_s)}</div>
                `).join('')}</div>` : ''}
              </div>` : '';

            return `
              <div class="substep-item${subSel ? ' selected' : ''}" data-subkey="${esc(skey)}" data-turn-parent="${ut.turn_num}">
                <div class="list-top tcard-top" style="font-family:var(--mono);font-size:10.5px">
                  <span style="color:var(--fg)">${tr(`第 ${sb.sub_num} 步`, `Step ${sb.sub_num}`)}<span class="sub-toggle-hint"> · <span style="color:var(--cyan)">${dOpen ? tr('收起', 'Hide') : tr('详情', 'Details')}</span></span></span>
                  <span style="color:var(--text-dim)">${fmtMsStamp(sb.ts_ms)}</span>
                  <span style="margin-left:auto">${drawSegBar(sb.wait_s, sb.gen_s, sb.tool_s, sb.retry_s)}</span>
                  <strong style="color:var(--fg);white-space:nowrap;flex-shrink:0">${fmtPreciseDur(sb.total_s)}</strong>
                </div>
                <div style="font-size:11px;color:var(--fg);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(sb.action_summary)}</div>
                <div class="tcard-metrics" style="font-size:10px">
                  <span>${tr('上下文', 'Ctx')} <strong>${sb.context_tokens ? fmtNum(sb.context_tokens) : '—'}</strong></span>
                  <span>${tr('输出', 'Out')} <strong>${sb.output_tokens ? fmtNum(sb.output_tokens) : '—'}</strong></span>
                  <span>${tr('缓存', 'Hit')} <strong>${sb.context_tokens ? fmtPct(sb.cache_hit_rate) : '—'}</strong></span>
                  <span>${tr('首tok', 'TTFT')} <strong>${fmtPreciseDur(sb.ttft_s)}</strong></span>
                  <span>${tr('模型', 'Model')} <strong>${fmtPreciseDur(sb.model_s)}</strong></span>
                  <span>${tr('速度', 'TPS')} <strong>${sb.tps ? sb.tps + ' tok/s' : '—'}</strong></span>
                  <span>${tr('工具', 'Tool')} <strong>${fmtPreciseDur(sb.tool_s)}</strong></span>
                </div>
              </div>
              ${detHtml}`;
          }).join('')}</div>`;
        }

        return `
          <div class="tcard ${isOpen ? 'open' : ''}${isSel ? ' selected' : ''}" data-turn-card="${ut.turn_num}">
            <div class="tcard-main" data-turn-num="${ut.turn_num}">
              <div class="list-top tcard-top">
                <span class="step-idx" style="color:var(--fg)">${isOpen ? '▾' : '▸'} ${tr(`第 ${ut.turn_num} 轮`, `Turn #${ut.turn_num}`)}</span>
                <span style="font-family:var(--mono);font-size:10.5px;color:var(--cyan)">${fmtTime(ut.created_ts)}</span>
                ${ut.retry_count > 0 ? `<span class="badge" style="background:var(--retry-bg);color:var(--retry-fg)">${tr(`重试 ${ut.retry_count} 次`, `${ut.retry_count} retries`)}</span>` : ''}
                <span style="margin-left:auto;display:flex;align-items:center;gap:6px;flex-shrink:0">
                  ${drawSegBar(ut.wait_s, ut.gen_s, ut.tool_s, ut.retry_s)}
                  <strong style="font-family:var(--mono);font-size:11px;white-space:nowrap">${fmtPreciseDur(ut.total_s)}</strong>
                </span>
              </div>
              <div style="font-size:12px;font-weight:600;color:var(--fg)">${hlEsc(ut.trigger, state.turnsQuery)}</div>
              <div style="display:flex;flex-wrap:wrap;gap:3px">${pills || `<span style="color:var(--text-muted);font-size:11px">${esc(ut.reply_preview || tr('直接回复', 'Direct reply'))}</span>`}</div>
              <div class="tcard-metrics">
                <span>${tr('上下文', 'Ctx')} <strong>${fmtNum(ut.context_tokens)}</strong></span>
                <span>${tr('输出', 'Out')} <strong>${fmtNum(ut.output_tokens)}</strong></span>
                <span>${tr('缓存', 'Hit')} <strong>${fmtPct(ut.cache_hit_rate)}</strong></span>
                <span>${tr('首tok', 'TTFT')} <strong>${fmtPreciseDur(ut.ttft_s)}</strong></span>
                <span>${tr('模型', 'Model')} <strong>${fmtPreciseDur(ut.model_s)}</strong></span>
                <span>${tr('速度', 'TPS')} <strong>${ut.tps ? ut.tps + ' tok/s' : '—'}</strong></span>
                <span>${tr('工具', 'Tool')} <strong>${fmtPreciseDur(ut.tool_s)}</strong></span>
              </div>
            </div>
            ${subsHtml}
          </div>`;
      }).join('');

      const prevListPane = elTurnsBody.querySelector('.turns-list-pane');
      const prevInspPane = $('turnsInspector');
      const prevInspScrollTop = prevInspPane ? prevInspPane.scrollTop : 0;
      let effAnchor = anchorSpec;
      if (!effAnchor && prevListPane && prevListPane.scrollTop > 20) {
        const pRect = prevListPane.getBoundingClientRect();
        for (const card of prevListPane.querySelectorAll('.tcard[data-turn-card]')) {
          if (card.getBoundingClientRect().bottom > pRect.top + 4) {
            effAnchor = { attr: 'data-turn-card', val: card.dataset.turnCard };
            break;
          }
        }
      }
      const prevAnchorEl = effAnchor ? findByData(prevListPane, effAnchor.attr, effAnchor.val) : null;
      const listSnap = capturePaneScroll(prevListPane, prevAnchorEl);

      elTurnsBody.classList.add('has-split');
      elTurnsBody.innerHTML = `
        <div class="turns-split">
          <div class="turns-list-pane">
            <div class="turns-summary">
              <div class="stat-box"><span class="k">${tr('总轮次', 'Total Turns')}</span><span class="v">${uts.length}</span></div>
              <div class="stat-box"><span class="k">${tr('平均轮耗时', 'Avg Duration')}</span><span class="v">${fmtPreciseDur(avgDur)}</span></div>
              <div class="stat-box"><span class="k">${tr('平均缓存命中', 'Avg Cache Hit')}</span><span class="v" style="color:var(--green)">${fmtPct(avgCache)}</span></div>
              <div class="stat-box"><span class="k">${tr('均速 / 重试', 'Speed / Retries')}</span><span class="v">${avgTps ? avgTps + ' t/s' : '—'}</span><span class="sub" style="${totalRetries > 0 ? 'color:var(--red)' : ''}">${tr('重试', 'Retries')} ${totalRetries}</span></div>
            </div>
            ${cardsHtml || `<div class="empty-state"><div class="empty-title">${tr('暂无匹配的轮次记录', 'No matching turns')}</div><button type="button" class="empty-action" id="btnResetTurnsFilter">${tr('清空搜索', 'Clear Search')}</button></div>`}
          </div>
          <aside class="turns-detail-pane" id="turnsInspector" aria-label="轮次详情检查器"></aside>
        </div>`;

      renderTurnsInspector(list);

      const nextListPane = elTurnsBody.querySelector('.turns-list-pane');
      const nextAnchorEl = effAnchor ? findByData(nextListPane, effAnchor.attr, effAnchor.val) : null;
      restorePaneScroll(nextListPane, listSnap, nextAnchorEl);
      const nextInspPane = $('turnsInspector');
      if (nextInspPane && prevInspScrollTop > 0 && !anchorSpec) nextInspPane.scrollTop = prevInspScrollTop;

      $('btnResetTurnsFilter')?.addEventListener('click', () => {
        state.turnsQuery = '';
        if (elTurnsSearch) elTurnsSearch.value = '';
        if (state.lastData) renderTurns(state.lastData, true);
      });
      elTurnsBody.querySelectorAll('[data-turn-num]').forEach((el) => {
        el.addEventListener('click', () => {
          const n = Number(el.dataset.turnNum);
          state.selectedTurnNum = n;
          state.selectedSubKey = null;
          if (state.openTurns.has(n)) state.openTurns.delete(n); else state.openTurns.add(n);
          renderTurns(state.lastData, true, { attr: 'data-turn-card', val: n });
        });
      });
      elTurnsBody.querySelectorAll('.turns-list-pane [data-toggle-gantt]').forEach((hdr) => {
        hdr.addEventListener('click', (ev) => {
          ev.stopPropagation();
          const n = Number(hdr.dataset.toggleGantt);
          if (state.openGanttTurns.has(n)) state.openGanttTurns.delete(n);
          else state.openGanttTurns.add(n);
          renderTurns(state.lastData, true, { attr: 'data-toggle-gantt', val: n });
        });
      });
      elTurnsBody.querySelectorAll('[data-subkey]').forEach((el) => {
        el.addEventListener('click', (ev) => {
          ev.stopPropagation();
          const k = el.dataset.subkey;
          const parentTurn = Number(el.dataset.turnParent);
          if (Number.isFinite(parentTurn)) state.selectedTurnNum = parentTurn;
          state.selectedSubKey = k;
          if (document.documentElement.classList.contains('layout-wide')) {
            renderTurnsInspector(list);
            return;
          }
          if (state.openSubsteps.has(k)) state.openSubsteps.delete(k); else state.openSubsteps.add(k);
          renderTurns(state.lastData, true, { attr: 'data-subkey', val: k });
        });
      });
    }

