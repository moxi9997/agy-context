
    function makeActSig(data) {
      const openCmds = Array.from(state.openCmdIdx).sort((a, b) => a - b).join(',');
      const openFiles = Array.from(state.openFilePaths).sort().join(',');
      return `${data?.active ? 1 : 0}|${data?.session?.conversation_id || ''}|${data?.stats?.latest_step ?? -1}|${data?.commands?.total ?? 0}|${data?.files?.unique_files ?? 0}|${state.actSub}|${state.actQuery}|${state.cmdProgFilter}|${openCmds}|${state.fileOpFilter}|${openFiles}`;
    }

    function fileOpBadge(op) {
      if (op === 'edit') return `<span class="badge badge-user">${tr('修改', 'Edit')}</span>`;
      if (op === 'write') return `<span class="badge badge-model">${tr('写入', 'Write')}</span>`;
      if (op === 'read') return `<span class="badge badge-tool">${tr('读取', 'Read')}</span>`;
      return `<span class="badge badge-system">${tr('搜索', 'Search')}</span>`;
    }

    function renderFileDiffHunks(hunks) {
      if (!Array.isArray(hunks) || !hunks.length) return '';
      return `<div class="file-diff-wrap">${hunks.map((h) => {
        const rows = [];
        for (const l of h.context_before || []) rows.push(`<div class="diff-ln ctx">  ${esc(l)}</div>`);
        for (const l of h.old_lines || []) rows.push(`<div class="diff-ln del">- ${esc(l)}</div>`);
        for (const l of h.new_lines || []) rows.push(`<div class="diff-ln add">+ ${esc(l)}</div>`);
        for (const l of h.context_after || []) rows.push(`<div class="diff-ln ctx">  ${esc(l)}</div>`);
        if (h.truncated) {
          rows.push(`<div class="diff-ln ctx">  … (${tr('已截断预览，实际变更', 'Truncated preview, total')} -${h.old_total || 0}/+${h.new_total || 0} ${tr('行', 'lines')})</div>`);
        }
        return `<div class="diff-hunk">${rows.join('')}</div>`;
      }).join('')}</div>`;
    }

    function renderFileInspector(list) {
      const pane = $('fileInspector');
      if (!pane) return;
      const items = Array.isArray(list) ? list : [];
      if (!items.length) {
        pane.innerHTML = `
          <div class="insp-inner">
            <div class="empty-state">
              <div class="empty-icon">▤</div>
              <div class="empty-title">文件活动检查器</div>
              <div class="empty-desc">选择左侧任意文件，查看该文件在本会话中的全部读/改/写时间线与行号变更。</div>
            </div>
          </div>`;
        return;
      }
      let pos = items.findIndex((f) => f.path === state.selectedFilePath);
      if (pos < 0) pos = 0;
      const f = items[pos];
      state.selectedFilePath = f.path;

      elActBody.querySelectorAll('.file-card.selected').forEach((el) => el.classList.remove('selected'));
      const activeCard = findByData(elActBody, 'data-file-path', f.path);
      if (activeCard) activeCard.classList.add('selected');

      const events = Array.isArray(f.events) ? f.events : [];
      const totalOps = (f.read || 0) + (f.edit || 0) + (f.write || 0) + (f.search || 0);

      pane.innerHTML = `
        <div class="insp-inner">
          <div class="insp-hdr">
            <span class="list-name" style="font-size:13px;flex:0 1 auto">${esc(f.basename)}</span>
            ${(f.added_lines || f.removed_lines) ? `<span class="diff-add">+${f.added_lines}</span><span class="diff-del">-${f.removed_lines}</span>` : ''}
            <div class="insp-nav">
              <button class="icon-btn" id="fileInspJump" title="${tr('在实时流中查看最近一次操作', 'Jump to latest step in Live Tail')}">${tr('最近', 'Latest')} #${f.last_idx} ↗</button>
              <button class="icon-btn" id="fileInspPrev" ${pos <= 0 ? 'disabled style="opacity:.4;cursor:not-allowed"' : ''}>↑ ${tr('上一个', 'Prev')}</button>
              <button class="icon-btn" id="fileInspNext" ${pos >= items.length - 1 ? 'disabled style="opacity:.4;cursor:not-allowed"' : ''}>↓ ${tr('下一个', 'Next')}</button>
            </div>
          </div>

          <div class="insp-section">
            <div class="insp-sec-hdr">
              <span>${tr('文件路径', 'File Path')}</span>
              <button class="chip" id="fileInspCopyPath">${tr('复制路径', 'Copy Path')}</button>
            </div>
            <div class="insp-code" id="fileInspPathBox" style="padding:7px 10px;font-size:11px;cursor:pointer" title="${tr('点击复制文件路径', 'Click to copy file path')}">${esc(f.path)}</div>
          </div>

          <div class="insp-meta-grid">
            <div class="insp-kv"><span class="k">${tr('总操作次数', 'Total Ops')}</span><span class="v">${totalOps}</span></div>
            <div class="insp-kv"><span class="k">${tr('修改 / 写入', 'Edit / Write')}</span><span class="v">${f.edit || 0} / ${f.write || 0}</span></div>
            <div class="insp-kv"><span class="k">${tr('读取 / 搜索', 'Read / Search')}</span><span class="v">${f.read || 0} / ${f.search || 0}</span></div>
            <div class="insp-kv"><span class="k">${tr('估算行变更', 'Est. Diff')}</span><span class="v"><span class="diff-add">+${f.added_lines || 0}</span> <span class="diff-del">-${f.removed_lines || 0}</span></span></div>
          </div>

          <div class="insp-section">
            <div class="insp-sec-hdr">
              <span>${tr('操作时间线 & Diff', 'Operation Timeline & Diff')}</span>
              <span style="font-family:var(--mono);font-size:10px;color:var(--text-dim)">${events.length} ${tr('条记录（点击定位实时流）', 'events (click to jump)')}</span>
            </div>
            <div class="row-list">
              ${events.length ? events.map((ev) => {
                const hasDiff = Array.isArray(ev.diff_hunks) && ev.diff_hunks.length > 0;
                const diffKey = `${f.path}#${ev.idx}`;
                const diffOpen = hasDiff && state.openDiffKeys.has(diffKey);
                return `
                <div class="file-tl-item" data-file-ev-step="${ev.idx}" title="${tr('点击定位实时流', 'Jump to Live Tail')} #${ev.idx}">
                  <div class="list-top">
                    <span class="step-idx">#${ev.idx}</span>
                    ${fileOpBadge(ev.op)}
                    <span class="badge-meta">${esc(ev.tool || ev.op)}</span>
                    ${(ev.added_lines || ev.removed_lines) ? `<span class="diff-add">+${ev.added_lines}</span><span class="diff-del">-${ev.removed_lines}</span>` : ''}
                    ${ev.duration_s ? `<span class="badge-meta">${fmtPreciseDur(ev.duration_s)}</span>` : ''}
                    ${hasDiff ? `<button class="chip" data-toggle-diff="${esc(diffKey)}" style="padding:1px 6px;font-size:10px">${diffOpen ? 'Diff ▾' : 'Diff ▸'}</button>` : ''}
                    <span class="step-time">${fmtTime(ev.created_ts)}</span>
                  </div>
                  <div class="step-summary" style="font-size:11.5px">${esc(ev.summary)}</div>
                  ${diffOpen ? renderFileDiffHunks(ev.diff_hunks) : ''}
                </div>`;
              }).join('') : `<div style="font-size:11px;color:var(--text-dim);padding:10px;text-align:center">${tr('最近一次触达于步骤', 'Last touched at step')} #${f.last_idx}</div>`}
            </div>
          </div>
        </div>
      `;

      const btnJump = $('fileInspJump');
      if (btnJump) btnJump.addEventListener('click', () => jumpToLiveStep(f.last_idx));
      const btnPrev = $('fileInspPrev');
      if (btnPrev && pos > 0) {
        btnPrev.addEventListener('click', () => {
          state.selectedFilePath = items[pos - 1].path;
          renderFileInspector(items);
          const row = findByData(elActBody, 'data-file-path', state.selectedFilePath);
          if (row) row.scrollIntoView({ block: 'nearest' });
        });
      }
      const btnNext = $('fileInspNext');
      if (btnNext && pos < items.length - 1) {
        btnNext.addEventListener('click', () => {
          state.selectedFilePath = items[pos + 1].path;
          renderFileInspector(items);
          const row = findByData(elActBody, 'data-file-path', state.selectedFilePath);
          if (row) row.scrollIntoView({ block: 'nearest' });
        });
      }
      const btnCopy = $('fileInspCopyPath');
      if (btnCopy) btnCopy.addEventListener('click', () => copyWithFeedback(f.path || '', btnCopy, tr('已复制文件路径', 'Copied file path')));
      const pathBox = $('fileInspPathBox');
      if (pathBox) pathBox.addEventListener('click', () => copyWithFeedback(f.path || '', btnCopy, tr('已复制文件路径', 'Copied file path')));
      pane.querySelectorAll('[data-toggle-diff]').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const key = btn.getAttribute('data-toggle-diff');
          const topBefore = pane.scrollTop;
          if (state.openDiffKeys.has(key)) state.openDiffKeys.delete(key);
          else state.openDiffKeys.add(key);
          renderFileInspector(items);
          pane.scrollTop = topBefore;
        });
      });
      pane.querySelectorAll('.file-diff-wrap').forEach((wrap) => {
        wrap.addEventListener('click', (e) => e.stopPropagation());
      });
      pane.querySelectorAll('[data-file-ev-step]').forEach((el) => {
        el.addEventListener('click', () => jumpToLiveStep(Number(el.dataset.fileEvStep)));
      });
    }

    // ---------- TAB 3: COMMANDS & FILES ----------
    function renderCmdInspector(list) {
      const pane = $('cmdInspector');
      if (!pane) return;
      const items = Array.isArray(list) ? list : [];
      if (!items.length) {
        pane.innerHTML = `
          <div class="insp-inner">
            <div class="empty-state">
              <div class="empty-icon">⌘</div>
              <div class="empty-title">命令检查器</div>
              <div class="empty-desc">选择左侧任意命令查看完整脚本、退出状态与耗时。</div>
            </div>
          </div>`;
        return;
      }
      let pos = items.findIndex((c) => c.idx === state.selectedCmdIdx);
      if (pos < 0) pos = 0;
      const c = items[pos];
      state.selectedCmdIdx = c.idx;

      elActBody.querySelectorAll('.cmd-card.selected').forEach((el) => el.classList.remove('selected'));
      const activeCard = elActBody.querySelector(`.cmd-card[data-cmd-idx="${c.idx}"]`);
      if (activeCard) activeCard.classList.add('selected');

      const exitBadge = c.exit_code === null || c.exit_code === undefined
        ? `<span class="badge-meta">运行中 / 未知</span>`
        : (c.exit_code === 0 ? `<span class="badge badge-exit-ok">exit 0</span>` : `<span class="badge badge-exit-err">exit ${c.exit_code}</span>`);
      const cmdLines = String(c.command || '').split(/\r?\n/).length;

      pane.innerHTML = `
        <div class="insp-inner">
        <div class="insp-hdr">
          <span class="step-idx" style="font-size:13px;color:var(--fg)">#${c.idx}</span>
          <span class="badge badge-tool">${esc(c.program)}</span>
          ${exitBadge}
          <span class="step-time" style="margin-left:0">${fmtTime(c.created_ts)}</span>
          <div class="insp-nav">
            <button class="icon-btn" id="cmdInspJump" title="在实时流中查看该步骤">定位步骤 ↗</button>
            <button class="icon-btn" id="cmdInspPrev" ${pos <= 0 ? 'disabled style="opacity:.4;cursor:not-allowed"' : ''}>↑ 上一条</button>
            <button class="icon-btn" id="cmdInspNext" ${pos >= items.length - 1 ? 'disabled style="opacity:.4;cursor:not-allowed"' : ''}>↓ 下一条</button>
          </div>
        </div>

        <div class="insp-meta-grid">
          <div class="insp-kv"><span class="k">主程序</span><span class="v">${esc(c.program)}</span></div>
          <div class="insp-kv"><span class="k">执行耗时</span><span class="v">${c.duration_s ? fmtPreciseDur(c.duration_s) : '—'}</span></div>
          <div class="insp-kv"><span class="k">退出码</span><span class="v" style="${c.exit_code && c.exit_code !== 0 ? 'color:var(--red)' : (c.exit_code === 0 ? 'color:var(--green)' : '')}">${c.exit_code ?? '—'}</span></div>
          <div class="insp-kv"><span class="k">命令总行数</span><span class="v">${cmdLines} 行</span></div>
        </div>

        ${c.summary ? `
        <div class="insp-section">
          <div class="insp-sec-hdr"><span>执行意图 / 摘要</span></div>
          <div class="step-summary" style="font-size:12.5px;user-select:text">${esc(c.summary)}</div>
        </div>` : ''}

        <div class="insp-section">
          <div class="insp-sec-hdr">
            <span>完整命令</span>
            <button class="chip" id="cmdInspCopy">复制命令</button>
          </div>
          <div class="insp-code">$ ${esc(c.command)}</div>
        </div>
        </div>
      `;

      const btnJump = $('cmdInspJump');
      if (btnJump) {
        btnJump.addEventListener('click', () => jumpToLiveStep(c.idx));
      }
      const btnPrev = $('cmdInspPrev');
      if (btnPrev && pos > 0) {
        btnPrev.addEventListener('click', () => {
          state.selectedCmdIdx = items[pos - 1].idx;
          renderCmdInspector(items);
          const row = elActBody.querySelector(`.cmd-card[data-cmd-idx="${state.selectedCmdIdx}"]`);
          if (row) row.scrollIntoView({ block: 'nearest' });
        });
      }
      const btnNext = $('cmdInspNext');
      if (btnNext && pos < items.length - 1) {
        btnNext.addEventListener('click', () => {
          state.selectedCmdIdx = items[pos + 1].idx;
          renderCmdInspector(items);
          const row = elActBody.querySelector(`.cmd-card[data-cmd-idx="${state.selectedCmdIdx}"]`);
          if (row) row.scrollIntoView({ block: 'nearest' });
        });
      }
      const btnCopy = $('cmdInspCopy');
      if (btnCopy) {
        btnCopy.addEventListener('click', () => {
          if (c.command) copyWithFeedback(c.command, btnCopy, tr('已复制命令', 'Copied command'));
        });
      }
    }

    function renderActivity(data, force = false) {
      const actSig = makeActSig(data);
      if (!force && actSig === state.lastActSig) return;
      state.lastActSig = actSig;
      if (!data?.active) {
        elActBody.classList.remove('has-split');
        elActBody.innerHTML = `<div class="empty-state"><div class="empty-icon">⌘</div><div class="empty-title">暂无活动记录</div></div>`;
        return;
      }

      const q = state.actQuery.trim().toLowerCase();

      if (state.actSub === 'commands') {
        const cmds = data.commands || { total: 0, succeeded: 0, failed: 0, total_duration_s: 0, programs: [], items: [] };
        const progsHtml = (cmds.programs || []).map(([prog, cnt]) => {
          const active = state.cmdProgFilter === prog ? ' active' : '';
          return `<button class="chip${active}" data-prog="${esc(prog)}">${esc(prog)} (${cnt})</button>`;
        }).join('');

        const list = (cmds.items || []).filter((c) => {
          if (state.cmdProgFilter && c.program !== state.cmdProgFilter) return false;
          if (q) {
            const hay = `#${c.idx} ${c.program} ${c.summary} ${c.command}`.toLowerCase();
            if (!hay.includes(q)) return false;
          }
          return true;
        });

        state.cmdListCache = list;
        const actCntEl = $('actSearchCnt');
        if (actCntEl) {
          const showCnt = Boolean(q || state.cmdProgFilter);
          actCntEl.style.display = showCnt ? 'inline-flex' : 'none';
          if (showCnt) actCntEl.textContent = `${list.length}/${(cmds.items || []).length}`;
        }
        if (list.length && (state.selectedCmdIdx === null || !list.some((c) => c.idx === state.selectedCmdIdx))) {
          state.selectedCmdIdx = list[0].idx;
        }
        const cmdByIdx = new Map(list.map((c) => [c.idx, c]));
        const prevActList = elActBody.querySelector('.act-list-pane');
        const prevActListTop = (prevActList && prevActList.dataset.actSub === 'commands') ? prevActList.scrollTop : 0;
        const prevCmdInsp = $('cmdInspector');
        const prevCmdInspTop = prevCmdInsp ? prevCmdInsp.scrollTop : 0;
        elActBody.classList.add('has-split');

        elActBody.innerHTML = `
          <div class="act-split">
            <div class="act-list-pane" data-act-sub="commands">
              <div class="card">
                <div class="grid-3">
                  <div class="stat-box"><span class="k">${tr('命令总数', 'Total Commands')}</span><span class="v">${cmds.total}</span></div>
                  <div class="stat-box"><span class="k">${tr('成功 / 失败', 'OK / Failed')}</span><span class="v"><span style="color:var(--green)">${cmds.succeeded}</span> / <span style="color:${cmds.failed > 0 ? 'var(--red)' : 'var(--text-muted)'}">${cmds.failed}</span></span></div>
                  <div class="stat-box"><span class="k">${tr('累计耗时', 'Total Duration')}</span><span class="v">${fmtDuration(cmds.total_duration_s)}</span></div>
                </div>
                ${progsHtml ? `<div style="display:flex;flex-wrap:wrap;gap:4px">${progsHtml}</div>` : ''}
              </div>
              <div class="act-grid">
                ${list.length ? list.map((c) => {
                  const isOpen = state.openCmdIdx.has(c.idx);
                  const isSel = c.idx === state.selectedCmdIdx;
                  const exitTag = c.exit_code === null || c.exit_code === undefined
                    ? ''
                    : (c.exit_code === 0 ? `<span class="badge badge-exit-ok">exit 0</span>` : `<span class="badge badge-exit-err">exit ${c.exit_code}</span>`);
                  const firstLine = String(c.command || '').split(/\r?\n/).find((l) => l.trim()) || '';
                  return `
                    <div class="list-item clickable cmd-card${isOpen ? ' expanded' : ''}${isSel ? ' selected' : ''}" data-cmd-idx="${c.idx}">
                      <div class="list-top">
                        <span class="cmd-chevron">${isOpen ? '▾' : '▸'}</span>
                        <span class="step-idx">#${c.idx}</span>
                        <span class="badge badge-tool">${esc(c.program)}</span>
                        ${exitTag}
                        ${c.duration_s ? `<span class="badge-meta">${fmtDuration(c.duration_s)}</span>` : ''}
                        <span class="step-time">${fmtTime(c.created_ts)}</span>
                      </div>
                      ${c.summary
                        ? `<div class="cmd-summary">${hlEsc(c.summary, state.actQuery)}</div>`
                        : (firstLine ? `<div class="cmd-preview">$ ${hlEsc(firstLine, state.actQuery)}</div>` : '')}
                      <div class="cmd-code-wrap">
                        <div class="step-cmd">$ ${esc(c.command)}</div>
                        <button class="cmd-copy-btn" type="button" data-cmd-copy="${c.idx}">复制</button>
                      </div>
                    </div>`;
                }).join('') : `<div class="empty-state"><div class="empty-title">${tr('暂无匹配的命令记录', 'No matching commands')}</div><button type="button" class="empty-action" id="btnResetCmdFilter">${tr('清空筛选条件', 'Reset Filters')}</button></div>`}
              </div>
            </div>
            <aside class="act-detail-pane" id="cmdInspector" aria-label="命令详情检查器"></aside>
          </div>
        `;

        renderCmdInspector(list);
        const nextActList = elActBody.querySelector('.act-list-pane');
        if (nextActList && prevActListTop > 0) nextActList.scrollTop = prevActListTop;
        const nextCmdInsp = $('cmdInspector');
        if (nextCmdInsp && prevCmdInspTop > 0) nextCmdInsp.scrollTop = prevCmdInspTop;

        elActBody.querySelectorAll('[data-prog]').forEach((b) => {
          b.addEventListener('click', () => {
            state.cmdProgFilter = state.cmdProgFilter === b.dataset.prog ? '' : b.dataset.prog;
            renderActivity(state.lastData);
          });
        });

        elActBody.querySelectorAll('.cmd-card').forEach((card) => {
          card.addEventListener('click', () => {
            const idx = Number(card.dataset.cmdIdx);
            state.selectedCmdIdx = idx;
            if (document.documentElement.classList.contains('layout-wide')) {
              renderCmdInspector(list);
              return;
            }
            const willOpen = !state.openCmdIdx.has(idx);
            if (willOpen) state.openCmdIdx.add(idx);
            else state.openCmdIdx.delete(idx);
            card.classList.toggle('expanded', willOpen);
            const chev = card.querySelector('.cmd-chevron');
            if (chev) chev.textContent = willOpen ? '▾' : '▸';
            state.lastActSig = makeActSig(state.lastData);
          });
        });

        elActBody.querySelectorAll('.cmd-code-wrap').forEach((wrap) => {
          wrap.addEventListener('click', (e) => e.stopPropagation());
        });

        elActBody.querySelectorAll('[data-cmd-copy]').forEach((btn) => {
          btn.addEventListener('click', (e) => {
            e.stopPropagation();
            const item = cmdByIdx.get(Number(btn.dataset.cmdCopy));
            if (item?.command) copyWithFeedback(item.command, btn, tr('已复制命令', 'Copied command'));
          });
        });
        $('btnResetCmdFilter')?.addEventListener('click', () => {
          state.cmdProgFilter = '';
          state.actQuery = '';
          if (elActSearch) elActSearch.value = '';
          if (state.lastData) renderActivity(state.lastData, true);
        });
      } else {
        const files = data.files || { totals: { read: 0, edit: 0, write: 0, search: 0, added_lines: 0, removed_lines: 0 }, unique_files: 0, items: [] };
        const t = files.totals || {};
        const opBtns = [
          ['all', `${tr('全部', 'All')} (${files.unique_files || 0})`],
          ['edit', `${tr('修改', 'Edit')} (${t.edit || 0})`],
          ['write', `${tr('写入', 'Write')} (${t.write || 0})`],
          ['read', `${tr('读取', 'Read')} (${t.read || 0})`],
          ['search', `${tr('搜索', 'Search')} (${t.search || 0})`],
        ].map(([k, lbl]) => `<button class="chip ${state.fileOpFilter === k ? 'active' : ''}" data-fop="${k}">${lbl}</button>`).join('');

        const list = (files.items || []).filter((f) => {
          if (state.fileOpFilter !== 'all' && !(f[state.fileOpFilter] > 0)) return false;
          if (q && !(f.path.toLowerCase().includes(q) || f.basename.toLowerCase().includes(q))) return false;
          return true;
        });

        state.fileListCache = list;
        const actCntEl = $('actSearchCnt');
        if (actCntEl) {
          const showCnt = Boolean(q || state.fileOpFilter !== 'all');
          actCntEl.style.display = showCnt ? 'inline-flex' : 'none';
          if (showCnt) actCntEl.textContent = `${list.length}/${(files.items || []).length}`;
        }
        if (list.length && (!state.selectedFilePath || !list.some((f) => f.path === state.selectedFilePath))) {
          state.selectedFilePath = list[0].path;
        }

        const fileBadges = (f) => [
          f.edit ? `<span class="badge badge-user">${tr('改', 'E')} ${f.edit}</span>` : '',
          f.write ? `<span class="badge badge-model">${tr('写', 'W')} ${f.write}</span>` : '',
          f.read ? `<span class="badge badge-tool">${tr('读', 'R')} ${f.read}</span>` : '',
          f.search ? `<span class="badge badge-system">${tr('搜', 'S')} ${f.search}</span>` : '',
        ].filter(Boolean).join(' ');

        const prevActList = elActBody.querySelector('.act-list-pane');
        const prevActListTop = (prevActList && prevActList.dataset.actSub === 'files') ? prevActList.scrollTop : 0;
        const prevFileInsp = $('fileInspector');
        const prevFileInspTop = prevFileInsp ? prevFileInsp.scrollTop : 0;
        elActBody.classList.add('has-split');

        elActBody.innerHTML = `
          <div class="act-split">
            <div class="act-list-pane" data-act-sub="files">
              <div class="card">
                <div class="grid-3">
                  <div class="stat-box"><span class="k">${tr('涉及文件', 'Files Touched')}</span><span class="v">${files.unique_files || 0}</span></div>
                  <div class="stat-box"><span class="k">${tr('改写 / 读取', 'Writes / Reads')}</span><span class="v">${(t.edit || 0) + (t.write || 0)} / ${t.read || 0}</span></div>
                  <div class="stat-box"><span class="k">${tr('估算行数变化', 'Est. Line Diff')}</span><span class="v"><span class="diff-add">+${t.added_lines || 0}</span> <span class="diff-del">-${t.removed_lines || 0}</span></span></div>
                </div>
                <div style="display:flex;flex-wrap:wrap;gap:4px">${opBtns}</div>
              </div>
              <div class="act-grid">
                ${list.length ? list.map((f) => {
                  const isOpen = state.openFilePaths.has(f.path);
                  const isSel = f.path === state.selectedFilePath;
                  const evs = Array.isArray(f.events) ? f.events : [];
                  return `
                    <div class="list-item clickable file-card${isOpen ? ' expanded' : ''}${isSel ? ' selected' : ''}" data-file-path="${esc(f.path)}">
                      <div class="list-top">
                        <span class="file-chevron">${isOpen ? '▾' : '▸'}</span>
                        <span class="list-name" title="${esc(f.path)}">${hlEsc(f.basename, state.actQuery)}</span>
                        ${fileBadges(f)}
                        ${(f.added_lines || f.removed_lines) ? `<span class="diff-add">+${f.added_lines}</span><span class="diff-del">-${f.removed_lines}</span>` : ''}
                      </div>
                      <div class="list-path">${hlEsc(f.short_path, state.actQuery)} · ${tr('最近', 'last')} #${f.last_idx}</div>
                      <div class="file-inline-tl">
                        ${evs.slice(0, 8).map((ev) => {
                          const hasDiff = Array.isArray(ev.diff_hunks) && ev.diff_hunks.length > 0;
                          const dk = `${f.path}#${ev.idx}`;
                          const dOpen = hasDiff && state.openDiffKeys.has(dk);
                          return `
                          <div class="file-tl-item" data-file-ev-step="${ev.idx}" style="padding:5px 7px">
                            <div class="list-top">
                              <span class="step-idx">#${ev.idx}</span>
                              ${fileOpBadge(ev.op)}
                              <span class="step-summary" style="font-size:11px;flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(ev.summary)}</span>
                              ${hasDiff ? `<button class="chip" data-narrow-diff="${esc(dk)}" style="padding:0 5px;font-size:9.5px">${dOpen ? 'Diff ▾' : 'Diff ▸'}</button>` : ''}
                              <span class="step-time">${fmtTime(ev.created_ts)}</span>
                            </div>
                            ${dOpen ? renderFileDiffHunks(ev.diff_hunks.slice(0, 1)) : ''}
                          </div>`;
                        }).join('') || `<div class="list-path">${tr('最近触达于步骤', 'Last touched at step')} #${f.last_idx}</div>`}
                      </div>
                    </div>`;
                }).join('') : `<div class="empty-state"><div class="empty-title">${tr('暂无匹配的文件活动', 'No matching files')}</div><button type="button" class="empty-action" id="btnResetFileFilter">${tr('清空筛选条件', 'Reset Filters')}</button></div>`}
              </div>
            </div>
            <aside class="act-detail-pane" id="fileInspector" aria-label="文件活动详情检查器"></aside>
          </div>
        `;

        renderFileInspector(list);
        const nextActList = elActBody.querySelector('.act-list-pane');
        if (nextActList && prevActListTop > 0) nextActList.scrollTop = prevActListTop;
        const nextFileInsp = $('fileInspector');
        if (nextFileInsp && prevFileInspTop > 0) nextFileInsp.scrollTop = prevFileInspTop;

        elActBody.querySelectorAll('[data-fop]').forEach((b) => {
          b.addEventListener('click', () => {
            state.fileOpFilter = b.dataset.fop;
            renderActivity(state.lastData);
          });
        });
        elActBody.querySelectorAll('.file-card').forEach((card) => {
          card.addEventListener('click', (ev) => {
            if (ev.target.closest('[data-file-ev-step]')) return;
            const fp = card.getAttribute('data-file-path');
            state.selectedFilePath = fp;
            if (document.documentElement.classList.contains('layout-wide')) {
              renderFileInspector(list);
              return;
            }
            const willOpen = !state.openFilePaths.has(fp);
            if (willOpen) state.openFilePaths.add(fp);
            else state.openFilePaths.delete(fp);
            card.classList.toggle('expanded', willOpen);
            const chev = card.querySelector('.file-chevron');
            if (chev) chev.textContent = willOpen ? '▾' : '▸';
            state.lastActSig = makeActSig(state.lastData);
          });
        });
        elActBody.querySelectorAll('[data-narrow-diff]').forEach((btn) => {
          btn.addEventListener('click', (ev) => {
            ev.stopPropagation();
            const dk = btn.getAttribute('data-narrow-diff');
            if (state.openDiffKeys.has(dk)) state.openDiffKeys.delete(dk);
            else state.openDiffKeys.add(dk);
            renderActivity(state.lastData, true);
          });
        });
        elActBody.querySelectorAll('[data-file-ev-step]').forEach((el) => {
          el.addEventListener('click', (ev) => {
            ev.stopPropagation();
            jumpToLiveStep(Number(el.dataset.fileEvStep));
          });
        });
        $('btnResetFileFilter')?.addEventListener('click', () => {
          state.fileOpFilter = 'all';
          state.actQuery = '';
          if (elActSearch) elActSearch.value = '';
          if (state.lastData) renderActivity(state.lastData, true);
        });
      }
    }

