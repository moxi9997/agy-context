    // ---------- KEYBOARD SHORTCUTS & THEME PREFERENCE SWITCHER ----------
    function initThemeAndShortcuts() {
      const themeBtn = $('themeBtn');
      const helpBtn = $('helpBtn');

      const THEME_META = {
        auto: { icon: '◐', label: '跟随宿主', title: '主题：跟随宿主（点击切换深色/浅色，快捷键 t）' },
        dark: { icon: '☾', label: '固定深色', title: '主题：固定深色（点击切换浅色，快捷键 t）' },
        light: { icon: '☀', label: '固定浅色', title: '主题：固定浅色（点击恢复跟随宿主，快捷键 t）' },
      };

      function syncThemeBtn() {
        if (!themeBtn || typeof window.__agyGetThemePref !== 'function') return;
        const pref = window.__agyGetThemePref();
        const meta = THEME_META[pref] || THEME_META.auto;
        themeBtn.textContent = meta.icon;
        themeBtn.title = meta.title;
        themeBtn.classList.toggle('active', pref !== 'auto');
      }

      function cycleThemePref() {
        if (typeof window.__agyGetThemePref !== 'function' || typeof window.__agySetThemePref !== 'function') return;
        const cur = window.__agyGetThemePref();
        const next = cur === 'auto' ? 'dark' : (cur === 'dark' ? 'light' : 'auto');
        window.__agySetThemePref(next);
        syncThemeBtn();
        showToast(`主题已切换：${THEME_META[next].label}`);
      }

      if (themeBtn) themeBtn.addEventListener('click', cycleThemePref);
      syncThemeBtn();

      const helpModalHtml = `
        <div id="helpBackdrop" class="upd-backdrop" role="dialog" aria-modal="true" aria-label="Keyboard Shortcuts">
          <div class="upd-modal" style="max-width:440px">
            <div class="upd-hdr">
              <div class="upd-title" id="helpModalTitle"></div>
              <button id="helpClose" class="upd-close" title="Esc">×</button>
            </div>
            <div class="shortcut-grid" id="helpShortcutGrid"></div>
          </div>
        </div>`;
      document.body.insertAdjacentHTML('beforeend', helpModalHtml);

      function renderHelpBody() {
        const titleEl = $('helpModalTitle');
        if (titleEl) titleEl.textContent = tr('键盘快捷键', 'Keyboard Shortcuts');
        const gridEl = $('helpShortcutGrid');
        if (!gridEl) return;
        gridEl.innerHTML = `
          <div class="shortcut-row"><span>${tr('切换 5 个标签页', 'Switch 5 tabs')}</span><span><span class="kbd">1</span>–<span class="kbd">5</span></span></div>
          <div class="shortcut-row"><span>${tr('聚焦当前页搜索', 'Focus search')}</span><span class="kbd">/</span></div>
          <div class="shortcut-row"><span>${tr('检查器上一条 / 下一条', 'Prev / Next item')}</span><span><span class="kbd">k</span> / <span class="kbd">j</span></span></div>
          <div class="shortcut-row"><span>${tr('方向键上下切换', 'Arrow navigation')}</span><span><span class="kbd">↑</span> / <span class="kbd">↓</span></span></div>
          <div class="shortcut-row"><span>${tr('切换主题（跟随/深/浅）', 'Cycle theme (Auto/Dark/Light)')}</span><span class="kbd">t</span></div>
          <div class="shortcut-row"><span>${tr('切换中英文界面', 'Toggle Chinese / English')}</span><span class="kbd">l</span></div>
          <div class="shortcut-row"><span>${tr('导出会话复盘报告', 'Export session report')}</span><span class="kbd">e</span></div>
          <div class="shortcut-row"><span>${tr('立即刷新数据', 'Refresh now')}</span><span class="kbd">r</span></div>
          <div class="shortcut-row"><span>${tr('关闭弹窗 / 清空搜索', 'Close modal / clear search')}</span><span class="kbd">Esc</span></div>`;
      }
      renderHelpBody();
      window.__agyRefreshModalsI18n = () => {
        renderHelpBody();
        if (typeof window.__agyRefreshAlertsI18n === 'function') window.__agyRefreshAlertsI18n();
      };

      const helpBackdrop = $('helpBackdrop');
      function openHelp() { helpBackdrop.classList.add('open'); }
      function closeHelp() { helpBackdrop.classList.remove('open'); }
      if (helpBtn) helpBtn.addEventListener('click', () => (helpBackdrop.classList.contains('open') ? closeHelp() : openHelp()));
      $('helpClose').addEventListener('click', closeHelp);
      helpBackdrop.addEventListener('click', (e) => { if (e.target === helpBackdrop) closeHelp(); });

      function stepActiveList(delta) {
        if (state.tab === 'live' && state.liveOrdered.length) {
          let pos = state.liveOrdered.findIndex((s) => s.idx === state.selectedLiveIdx);
          if (pos < 0) pos = 0;
          const next = Math.max(0, Math.min(state.liveOrdered.length - 1, pos + delta));
          state.selectedLiveIdx = state.liveOrdered[next].idx;
          renderLiveInspector(state.liveOrdered);
          const row = elFeed.querySelector(`.step[data-idx="${state.selectedLiveIdx}"]`);
          if (row) row.scrollIntoView({ block: 'nearest' });
          return true;
        }
        if (state.tab === 'turns' && state.turnsListCache.length) {
          let pos = state.turnsListCache.findIndex((u) => u.turn_num === state.selectedTurnNum);
          if (pos < 0) pos = 0;
          const next = Math.max(0, Math.min(state.turnsListCache.length - 1, pos + delta));
          state.selectedTurnNum = state.turnsListCache[next].turn_num;
          state.selectedSubKey = null;
          renderTurnsInspector(state.turnsListCache);
          const row = elTurnsBody.querySelector(`.tcard[data-turn-card="${state.selectedTurnNum}"]`);
          if (row) row.scrollIntoView({ block: 'nearest' });
          return true;
        }
        if (state.tab === 'activity') {
          if (state.actSub === 'commands' && state.cmdListCache.length) {
            let pos = state.cmdListCache.findIndex((c) => c.idx === state.selectedCmdIdx);
            if (pos < 0) pos = 0;
            const next = Math.max(0, Math.min(state.cmdListCache.length - 1, pos + delta));
            state.selectedCmdIdx = state.cmdListCache[next].idx;
            renderCmdInspector(state.cmdListCache);
            const row = elActBody.querySelector(`.cmd-card[data-cmd-idx="${state.selectedCmdIdx}"]`);
            if (row) row.scrollIntoView({ block: 'nearest' });
            return true;
          }
          if (state.actSub === 'files' && state.fileListCache.length) {
            let pos = state.fileListCache.findIndex((f) => f.path === state.selectedFilePath);
            if (pos < 0) pos = 0;
            const next = Math.max(0, Math.min(state.fileListCache.length - 1, pos + delta));
            state.selectedFilePath = state.fileListCache[next].path;
            renderFileInspector(state.fileListCache);
            const row = findByData(elActBody, 'data-file-path', state.selectedFilePath);
            if (row) row.scrollIntoView({ block: 'nearest' });
            return true;
          }
        }
        return false;
      }

      function focusActiveSearch() {
        const map = { live: elSearch, turns: elTurnsSearch, activity: elActSearch, fleet: elFleetSearch, context: $('cbSearchInput') };
        const inp = map[state.tab];
        if (inp) {
          inp.focus();
          inp.select();
          return true;
        }
        return false;
      }

      document.addEventListener('keydown', (e) => {
        const tag = (e.target && e.target.tagName) ? e.target.tagName.toUpperCase() : '';
        const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || Boolean(e.target && e.target.isContentEditable);

        if (e.key === 'Escape') {
          let closed = false;
          for (const id of ['expBackdrop', 'helpBackdrop', 'alertBackdrop', 'updBackdrop']) {
            const el = $(id);
            if (el && el.classList.contains('open')) {
              el.classList.remove('open');
              closed = true;
            }
          }
          if (closed) return;
          if (isTyping && e.target) {
            if (e.target.value) {
              e.target.value = '';
              e.target.dispatchEvent(new Event('input', { bubbles: true }));
            }
            e.target.blur();
          }
          return;
        }

        if (isTyping || e.metaKey || e.ctrlKey || e.altKey) return;

        const tabMap = { '1': 'live', '2': 'context', '3': 'turns', '4': 'fleet', '5': 'activity' };
        if (tabMap[e.key]) {
          e.preventDefault();
          switchTab(tabMap[e.key]);
          return;
        }
        if (e.key === '/') {
          if (focusActiveSearch()) e.preventDefault();
          return;
        }
        if (e.key === 'j' || e.key === 'ArrowDown') {
          if (stepActiveList(1)) e.preventDefault();
          return;
        }
        if (e.key === 'k' || e.key === 'ArrowUp') {
          if (stepActiveList(-1)) e.preventDefault();
          return;
        }
        if (e.key === 't') {
          e.preventDefault();
          cycleThemePref();
          return;
        }
        if (e.key === 'l') {
          e.preventDefault();
          toggleUiLang();
          return;
        }
        if (e.key === 'e') {
          e.preventDefault();
          if (typeof window.__agyOpenExport === 'function') window.__agyOpenExport();
          return;
        }
        if (e.key === 'r') {
          e.preventDefault();
          fetchActivity();
          showToast('正在刷新数据…');
          return;
        }
        if (e.key === '?') {
          e.preventDefault();
          helpBackdrop.classList.contains('open') ? closeHelp() : openHelp();
        }
      });
    }
