    // ---------- KEYBOARD SHORTCUTS, PREFERENCES POPOVER & THEME SWITCHER ----------
    function initThemeAndShortcuts() {
      const prefsBtn = $('prefsBtn');
      const prefsMenu = $('prefsMenu');

      const THEME_META = {
        auto: { icon: '◐', zh: '跟随', en: 'Auto' },
        dark: { icon: '☾', zh: '深色', en: 'Dark' },
        light: { icon: '☀', zh: '浅色', en: 'Light' },
      };

      function applyCurrency(nextCcy) {
        state.currency = nextCcy === 'CNY' ? 'CNY' : 'USD';
        try { localStorage.setItem('agy_ctx_ccy', state.currency); } catch {}
        if (state.lastData) {
          state.lastCtxSig = '';
          state.lastFleetSig = '';
          render(state.lastData);
        }
        renderPrefsMenu();
        showToast(state.currency === 'CNY' ? tr('费用已切换为人民币 (¥)', 'Currency: CNY (¥)') : tr('费用已切换为美元 ($)', 'Currency: USD ($)'));
      }

      function applyThemePref(next) {
        if (typeof window.__agySetThemePref !== 'function') return;
        window.__agySetThemePref(next);
        renderPrefsMenu();
        const m = THEME_META[next] || THEME_META.auto;
        showToast(tr(`主题已切换：${m.zh}`, `Theme: ${m.en}`));
      }

      function cycleThemePref() {
        if (typeof window.__agyGetThemePref !== 'function') return;
        const cur = window.__agyGetThemePref();
        const next = cur === 'auto' ? 'dark' : (cur === 'dark' ? 'light' : 'auto');
        applyThemePref(next);
      }

      function renderPrefsMenu() {
        if (!prefsMenu) return;
        const curTheme = typeof window.__agyGetThemePref === 'function' ? window.__agyGetThemePref() : 'auto';
        const curLang = typeof getUiLang === 'function' ? getUiLang() : 'zh';
        const curCcy = state.currency === 'CNY' ? 'CNY' : 'USD';
        prefsMenu.innerHTML = `
          <div class="prefs-row">
            <span>${tr('主题', 'Theme')}</span>
            <div class="tl-seg">
              <button class="${curTheme === 'auto' ? 'active' : ''}" data-pref-theme="auto">${tr('跟随', 'Auto')}</button>
              <button class="${curTheme === 'dark' ? 'active' : ''}" data-pref-theme="dark">${tr('深色', 'Dark')}</button>
              <button class="${curTheme === 'light' ? 'active' : ''}" data-pref-theme="light">${tr('浅色', 'Light')}</button>
            </div>
          </div>
          <div class="prefs-row">
            <span>${tr('语言', 'Language')}</span>
            <div class="tl-seg">
              <button class="${curLang === 'zh' ? 'active' : ''}" data-pref-lang="zh">中文</button>
              <button class="${curLang === 'en' ? 'active' : ''}" data-pref-lang="en">EN</button>
            </div>
          </div>
          <div class="prefs-row">
            <span>${tr('币种', 'Currency')}</span>
            <div class="tl-seg">
              <button class="${curCcy === 'USD' ? 'active' : ''}" data-pref-ccy="USD">$ USD</button>
              <button class="${curCcy === 'CNY' ? 'active' : ''}" data-pref-ccy="CNY">¥ CNY</button>
            </div>
          </div>
          <div class="prefs-sep"></div>
          <button class="prefs-action" id="prefsOpenCmdk" type="button">
            <span>${tr('极速命令面板', 'Command Palette')}</span>
            <span class="kbd">⌘K</span>
          </button>
          <button class="prefs-action" id="prefsOpenHelp" type="button">
            <span>${tr('键盘快捷键说明', 'Keyboard Shortcuts')}</span>
            <span class="kbd">?</span>
          </button>`;

        prefsMenu.querySelectorAll('[data-pref-theme]').forEach((b) => {
          b.addEventListener('click', (e) => { e.stopPropagation(); applyThemePref(b.dataset.prefTheme); });
        });
        prefsMenu.querySelectorAll('[data-pref-lang]').forEach((b) => {
          b.addEventListener('click', (e) => { e.stopPropagation(); setUiLang(b.dataset.prefLang); renderPrefsMenu(); });
        });
        prefsMenu.querySelectorAll('[data-pref-ccy]').forEach((b) => {
          b.addEventListener('click', (e) => { e.stopPropagation(); applyCurrency(b.dataset.prefCcy); });
        });
        $('prefsOpenCmdk')?.addEventListener('click', (e) => {
          e.stopPropagation();
          closePrefs();
          if (typeof window.__agyOpenPalette === 'function') window.__agyOpenPalette();
        });
        $('prefsOpenHelp')?.addEventListener('click', (e) => {
          e.stopPropagation();
          closePrefs();
          openHelp();
        });
      }

      function closePrefs() {
        if (prefsMenu) prefsMenu.classList.remove('open');
        if (prefsBtn) prefsBtn.classList.remove('active');
      }

      if (prefsBtn && prefsMenu) {
        prefsBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          const willOpen = !prefsMenu.classList.contains('open');
          if (willOpen) {
            renderPrefsMenu();
            prefsMenu.classList.add('open');
            prefsBtn.classList.add('active');
          } else {
            closePrefs();
          }
        });
        document.addEventListener('click', (e) => {
          if (prefsMenu.classList.contains('open') && !prefsMenu.contains(e.target) && e.target !== prefsBtn) {
            closePrefs();
          }
        });
      }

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
          <div class="shortcut-row"><span>${tr('极速命令面板', 'Command Palette')}</span><span class="kbd">⌘K</span></div>
          <div class="shortcut-row"><span>${tr('跳转后返回原页', 'Jump back to origin')}</span><span><span class="kbd">Alt</span>+<span class="kbd">[</span></span></div>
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
        renderPrefsMenu();
        if (typeof window.__agyRefreshAlertsI18n === 'function') window.__agyRefreshAlertsI18n();
      };

      const helpBackdrop = $('helpBackdrop');
      function openHelp() { helpBackdrop.classList.add('open'); }
      function closeHelp() { helpBackdrop.classList.remove('open'); }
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
          if (prefsMenu && prefsMenu.classList.contains('open')) {
            closePrefs();
            return;
          }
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

        if (e.altKey && e.key === '[') {
          if (popJumpBack()) e.preventDefault();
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
