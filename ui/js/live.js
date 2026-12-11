    // ---------- TAB 1: LIVE TAIL ----------
    function localizeStepLabel(st) {
      if (getUiLang() !== 'en') return st.label || '';
      const map = {
        '工具调用': 'Tool',
        '模型回复': 'Model',
        '模型消息': 'Model',
        '模型思考': 'Thinking',
        '用户输入': 'User',
        '模型重试': 'Retry',
        '失败重试': 'Retry',
        '系统事件': 'System',
        '上下文压缩': 'Compaction',
      };
      return map[st.label] || st.label || '';
    }

    function renderLiveInspector(ordered) {
      if (!elLiveInspector) return;
      const list = Array.isArray(ordered) ? ordered : [];
      if (!list.length) {
        elLiveInspector.innerHTML = `
          <div class="insp-inner">
            <div class="empty-state">
              <div class="empty-icon">◎</div>
              <div class="empty-title">${tr('步骤详情检查器', 'Step Detail Inspector')}</div>
              <div class="empty-desc">${tr('选择左侧任意步骤查看完整命令、参数与执行详情。', 'Select any step on the left to inspect full command, arguments, and details.')}</div>
            </div>
          </div>`;
        return;
      }
      let curPos = list.findIndex((s) => s.idx === state.selectedLiveIdx);
      if (curPos < 0) curPos = 0;
      const st = list[curPos];
      state.selectedLiveIdx = st.idx;

      elFeed.querySelectorAll('.step.selected').forEach((el) => el.classList.remove('selected'));
      const activeRow = elFeed.querySelector(`.step[data-idx="${st.idx}"]`);
      if (activeRow) activeRow.classList.add('selected');

      const cat = st.category || 'other';
      const timeStr = fmtTime(st.created_ts) || '—';
      const durStr = st.duration_s ? fmtPreciseDur(st.duration_s) : '—';
      const exitStr = st.exit_code === null || st.exit_code === undefined ? '—' : String(st.exit_code);
      const exitBadge = st.exit_code !== null && st.exit_code !== undefined
        ? (st.exit_code === 0 ? `<span class="badge badge-exit-ok">exit 0</span>` : `<span class="badge badge-exit-err">exit ${st.exit_code}</span>`)
        : '';
      const attemptBadge = st.attempt !== null && st.attempt !== undefined
        ? `<span class="badge badge-error">${tr(`第 ${st.attempt} 次重试`, `Retry #${st.attempt}`)}</span>`
        : '';
      const cmdPrefix = st.tool_name === 'run_command' || String(st.summary || '').startsWith('run_command') ? '$ ' : '→ ';
      const detailText = st.detail && st.detail !== st.summary && st.detail !== st.command ? st.detail : '';
      const detailLines = detailText ? detailText.split(/\r?\n/).length : 0;

      elLiveInspector.innerHTML = `
        <div class="insp-inner">
        <div class="insp-hdr">
          <span class="step-idx" style="font-size:13px;color:var(--fg)">#${st.idx}</span>
          <span class="badge badge-${esc(cat)}">${esc(localizeStepLabel(st))}</span>
          ${st.tool_name ? `<span class="badge-meta">${esc(st.tool_name)}</span>` : ''}
          ${attemptBadge}${exitBadge}
          <span class="step-time" style="margin-left:0">${esc(timeStr)}</span>
          <div class="insp-nav">
            <button class="icon-btn" id="liveInspPrev" ${curPos <= 0 ? 'disabled style="opacity:.4;cursor:not-allowed"' : ''} title="${tr('更新的一步', 'Newer step')}">↑ ${tr('较新', 'Newer')}</button>
            <button class="icon-btn" id="liveInspNext" ${curPos >= list.length - 1 ? 'disabled style="opacity:.4;cursor:not-allowed"' : ''} title="${tr('更早的一步', 'Older step')}">↓ ${tr('较早', 'Older')}</button>
          </div>
        </div>

        <div class="insp-meta-grid">
          <div class="insp-kv"><span class="k">${tr('步骤编号', 'Step')}</span><span class="v">#${st.idx}</span></div>
          <div class="insp-kv"><span class="k">${tr('工具 / 类型', 'Tool / Kind')}</span><span class="v">${esc(st.tool_name || localizeStepLabel(st))}</span></div>
          <div class="insp-kv"><span class="k">${tr('执行耗时', 'Duration')}</span><span class="v">${esc(durStr)}</span></div>
          <div class="insp-kv"><span class="k">${tr('退出码', 'Exit Code')}</span><span class="v" style="${st.exit_code && st.exit_code !== 0 ? 'color:var(--red)' : (st.exit_code === 0 ? 'color:var(--green)' : '')}">${esc(exitStr)}</span></div>
        </div>

        <div class="insp-section">
          <div class="insp-sec-hdr">
            <span>${tr('步骤摘要', 'Summary')}</span>
            <button class="chip" id="liveInspCopySum">${tr('复制摘要', 'Copy')}</button>
          </div>
          <div class="step-summary" style="font-size:12.5px;line-height:1.55;user-select:text">${esc(st.summary || localizeStepLabel(st))}</div>
        </div>

        ${st.command ? `
        <div class="insp-section">
          <div class="insp-sec-hdr">
            <span>${tr('执行命令 / 调用目标', 'Command / Target')}</span>
            <button class="chip" id="liveInspCopyCmd">${tr('复制命令', 'Copy Cmd')}</button>
          </div>
          <div class="insp-code">${esc(cmdPrefix + st.command)}</div>
        </div>` : ''}

        ${detailText ? `
        <div class="insp-section">
          <div class="insp-sec-hdr">
            <span>${tr('完整详情', 'Full Details')} · ${detailLines} ${tr('行', 'lines')}</span>
            <button class="chip" id="liveInspCopyDet">${tr('复制全文', 'Copy All')}</button>
          </div>
          <pre class="insp-pre">${esc(detailText)}</pre>
        </div>` : ''}
        </div>
      `;

      const prevBtn = $('liveInspPrev');
      if (prevBtn && curPos > 0) {
        prevBtn.addEventListener('click', () => {
          state.selectedLiveIdx = list[curPos - 1].idx;
          renderLiveInspector(list);
          const row = elFeed.querySelector(`.step[data-idx="${state.selectedLiveIdx}"]`);
          if (row) row.scrollIntoView({ block: 'nearest' });
        });
      }
      const nextBtn = $('liveInspNext');
      if (nextBtn && curPos < list.length - 1) {
        nextBtn.addEventListener('click', () => {
          state.selectedLiveIdx = list[curPos + 1].idx;
          renderLiveInspector(list);
          const row = elFeed.querySelector(`.step[data-idx="${state.selectedLiveIdx}"]`);
          if (row) row.scrollIntoView({ block: 'nearest' });
        });
      }
      const copySum = $('liveInspCopySum');
      if (copySum) copySum.addEventListener('click', () => copyWithFeedback(st.summary || st.label || '', copySum, tr('已复制步骤摘要', 'Copied summary')));
      const copyCmd = $('liveInspCopyCmd');
      if (copyCmd) copyCmd.addEventListener('click', () => copyWithFeedback(st.command || '', copyCmd, tr('已复制命令', 'Copied command')));
      const copyDet = $('liveInspCopyDet');
      if (copyDet) copyDet.addEventListener('click', () => copyWithFeedback(detailText, copyDet, tr('已复制步骤详情', 'Copied details')));
    }

    function renderLive(data, force = false) {
      const liveSig = `${data?.active ? 1 : 0}|${data?.session?.conversation_id || ''}|${data?.stats?.latest_step ?? -1}|${data?.steps?.length ?? 0}|${data?.stats?.failure_count ?? 0}|${state.filterCat}|${state.searchQuery}`;
      if (!force && liveSig === state.lastLiveSig) return;
      state.lastLiveSig = liveSig;

      if (!data || !data.active) {
        state.liveOrdered = [];
        elFeed.innerHTML = `
          <div class="empty-state">
            <div class="empty-icon">◎</div>
            <div class="empty-title">暂无会话记录</div>
            <div class="empty-desc">已开启纯只读监听，每 2 秒自动检测会话活动。</div>
          </div>`;
        elJumpBtn.classList.remove('show');
        renderLiveInspector([]);
        return;
      }

      const steps = data.steps || [];
      const q = state.searchQuery.trim().toLowerCase();
      const filtered = steps.filter((st) => {
        if (state.filterCat !== 'all' && st.category !== state.filterCat) return false;
        if (q) {
          const hay = `#${st.idx} ${st.label} ${st.tool_name} ${st.summary} ${st.command} ${st.detail}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });

      const liveCntEl = $('liveSearchCnt');
      if (liveCntEl) {
        const showCnt = Boolean(q || state.filterCat !== 'all');
        liveCntEl.style.display = showCnt ? 'inline-flex' : 'none';
        if (showCnt) liveCntEl.textContent = `${filtered.length}/${steps.length}`;
      }

      if (!filtered.length) {
        state.liveOrdered = [];
        elFeed.innerHTML = `
          <div class="empty-state">
            <div class="empty-icon">⌕</div>
            <div class="empty-title">${tr('当前筛选条件下暂无步骤', 'No matching steps')}</div>
            <div class="empty-desc">${tr(`共 ${steps.length} 条步骤被当前过滤条件隐藏。`, `${steps.length} steps hidden by active filters.`)}</div>
            <button type="button" class="empty-action" id="btnResetLiveFilter">${tr('清空筛选条件', 'Reset Filters')}</button>
          </div>`;
        $('btnResetLiveFilter')?.addEventListener('click', () => {
          state.filterCat = 'all';
          state.searchQuery = '';
          if (elSearch) elSearch.value = '';
          document.querySelectorAll('#view-live .chip').forEach((c) => c.classList.toggle('active', c.dataset.cat === 'all'));
          if (state.lastData) renderLive(state.lastData, true);
        });
        elJumpBtn.classList.remove('show');
        renderLiveInspector([]);
        return;
      }

      const wasAtTop = elFeed.scrollTop <= 28;
      const prevScrollTop = elFeed.scrollTop;
      const ordered = filtered.slice().sort((a, b) => b.idx - a.idx);
      state.liveOrdered = ordered;
      if (state.selectedLiveIdx === null || !ordered.some((s) => s.idx === state.selectedLiveIdx)) {
        state.selectedLiveIdx = ordered[0].idx;
      }

      elFeed.innerHTML = ordered.map((st) => {
        const isExpanded = state.expandedIdx.has(st.idx);
        const isSelected = st.idx === state.selectedLiveIdx;
        const cat = st.category || 'other';
        const timeStr = fmtTime(st.created_ts);
        const durBadge = st.duration_s && st.duration_s >= 1 ? `<span class="badge-meta">${fmtDuration(st.duration_s)}</span>` : '';
        const attemptBadge = st.attempt !== null && st.attempt !== undefined ? `<span class="badge badge-error">${tr(`第 ${st.attempt} 次重试`, `Retry #${st.attempt}`)}</span>` : '';
        const exitBadge = st.exit_code !== null && st.exit_code !== undefined && st.exit_code !== 0 ? `<span class="badge badge-exit-err">exit ${st.exit_code}</span>` : '';
        let cmdBlock = '';
        if (st.command) {
          const prefix = st.tool_name === 'run_command' || st.summary.startsWith('run_command') ? '$ ' : '→ ';
          cmdBlock = `<div class="step-cmd">${hlEsc(prefix + st.command, state.searchQuery)}</div>`;
        }
        const hasExtraDetail = st.detail && st.detail !== st.summary && st.detail !== st.command;
        const detailBlock = hasExtraDetail ? `<div class="step-detail">${esc(st.detail)}</div>` : '';
        return `
          <div class="step cat-${esc(cat)}${isExpanded ? ' expanded' : ''}${isSelected ? ' selected' : ''}" data-idx="${st.idx}">
            <div class="step-top">
              <span class="step-idx">#${st.idx}</span>
              <span class="badge badge-${esc(cat)}">${esc(localizeStepLabel(st))}</span>
              ${attemptBadge}${exitBadge}${durBadge}
              <span class="step-time">${esc(timeStr)}</span>
            </div>
            <div class="step-summary">${hlEsc(st.summary || localizeStepLabel(st), state.searchQuery)}</div>
            ${cmdBlock}${detailBlock}
          </div>`;
      }).join('');

      renderLiveInspector(ordered);

      if (state.autoFollow && wasAtTop) {
        elFeed.scrollTop = 0;
        state.unseenCount = 0;
        elJumpBtn.classList.remove('show');
      } else {
        elFeed.scrollTop = prevScrollTop;
        if (state.unseenCount > 0) {
          elJumpBtn.textContent = `↑ ${state.unseenCount} 条新步骤`;
          elJumpBtn.classList.add('show');
        }
      }
    }

    function jumpToLiveStep(stepIdx) {
      const idx = Number(stepIdx);
      if (!Number.isFinite(idx)) return;
      const prevTab = state.tab;
      if (prevTab && prevTab !== 'live') pushJumpBack(prevTab);
      state.selectedLiveIdx = idx;
      state.expandedIdx.add(idx);
      state.filterCat = 'all';
      state.searchQuery = '';
      if (elSearch) elSearch.value = '';
      document.querySelectorAll('#view-live .chip').forEach((ch) => ch.classList.toggle('active', ch.dataset.cat === 'all'));
      switchTab('live');
      requestAnimationFrame(() => {
        const row = elFeed.querySelector(`.step[data-idx="${idx}"]`);
        if (row) {
          row.scrollIntoView({ block: 'center', behavior: 'smooth' });
          spotlightStepRow(idx);
        }
      });
    }

