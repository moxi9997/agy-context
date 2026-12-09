    // ---------- LIGHTWEIGHT ZERO-DEPENDENCY I18N (中文 / EN) ----------
    const UI_LANG_KEY = 'agy_ctx_lang';

    function resolveInitialUiLang() {
      try {
        const saved = localStorage.getItem(UI_LANG_KEY);
        if (saved === 'zh' || saved === 'en') return saved;
      } catch {}
      try {
        const nav = String(navigator.language || '').toLowerCase();
        if (nav && !nav.startsWith('zh')) return 'en';
      } catch {}
      return 'zh';
    }

    let __uiLang = resolveInitialUiLang();

    function getUiLang() {
      return __uiLang;
    }

    function tr(zh, en) {
      return __uiLang === 'en' ? en : zh;
    }

    function applyStaticI18n() {
      document.documentElement.lang = __uiLang === 'en' ? 'en' : 'zh-CN';
      const setTxt = (id, zh, en) => { const el = $(id); if (el) el.textContent = tr(zh, en); };
      const setTitle = (id, zh, en) => { const el = $(id); if (el) el.title = tr(zh, en); };
      const setPh = (id, zh, en) => { const el = $(id); if (el) el.placeholder = tr(zh, en); };

      setTxt('hostBtn', '本会话', 'Host');
      setTxt('liveBtn', '运行中', 'Live');
      setTxt('followBtn', '跟随', 'Follow');
      setTxt('pauseBtn', state.paused ? '继续' : '暂停', state.paused ? 'Resume' : 'Pause');
      setTxt('exportBtn', '导出', 'Export');
      setTxt('langBtn', 'EN', '中');
      setTitle('langBtn', '切换界面语言 (中文 / English，快捷键 l)', 'Switch Language (中文 / English, shortcut l)');
      setTitle('exportBtn', '导出会话复盘报告 (快捷键 e)', 'Export Session Report (shortcut e)');
      setTitle('helpBtn', '键盘快捷键 (快捷键 ?)', 'Keyboard Shortcuts (shortcut ?)');
      setTitle('alertBellBtn', '主动异常提醒规则与记录', 'Proactive Alert Rules & History');

      // KPI labels
      const kpiMap = [
        ['#mStep .metric-label', '最新步骤', 'Latest Step'],
        ['#mCtx .metric-label', '窗口占用', 'Context'],
        ['#mFail .metric-label', '累计失败', 'Failures'],
      ];
      for (const [sel, zh, en] of kpiMap) {
        const el = document.querySelector(sel);
        if (el) el.textContent = tr(zh, en);
      }

      // Main tabs (preserve tab-count spans)
      const tabLabels = {
        live: ['实时流', 'Live'],
        context: ['上下文', 'Context'],
        turns: ['统计', 'Turns'],
        fleet: ['编队', 'Fleet'],
        activity: ['命令&文件', 'Cmds & Files'],
      };
      document.querySelectorAll('.tab-btn[data-tab]').forEach((btn) => {
        const pair = tabLabels[btn.dataset.tab];
        if (!pair) return;
        const cntSpan = btn.querySelector('.tab-count');
        const cntText = cntSpan ? cntSpan.textContent : '';
        const cntId = cntSpan ? cntSpan.id : '';
        btn.innerHTML = `${esc(tr(pair[0], pair[1]))}${cntId ? `<span class="tab-count" id="${cntId}">${esc(cntText)}</span>` : ''}`;
      });

      // Live filter chips
      const catLabels = { all: ['全部', 'All'], tool: ['工具', 'Tool'], error: ['失败', 'Error'], model: ['模型', 'Model'], user: ['用户', 'User'], system: ['系统', 'System'] };
      document.querySelectorAll('#view-live .chip[data-cat]').forEach((c) => {
        const p = catLabels[c.dataset.cat];
        if (p) c.textContent = tr(p[0], p[1]);
      });
      setPh('searchInput', '筛选命令/报错/#步骤', 'Filter commands / errors / #step');

      // Context subbar
      setTxt('btnViewWindow', '当前窗口', 'Window');
      setTxt('btnViewFull', '全程', 'Full');
      setTxt('btnCopyCompact', '复制 /compact', 'Copy /compact');

      // Turns subbar
      document.querySelectorAll('#view-turns [data-tord]').forEach((c) => {
        c.textContent = c.dataset.tord === 'desc' ? tr('最新在前', 'Newest') : tr('时间正序', 'Oldest');
      });
      setTxt('btnExpandAllTurns', state.openTurns?.size > 0 ? '收起全部' : '展开全部', state.openTurns?.size > 0 ? 'Collapse All' : 'Expand All');
      setPh('turnsSearch', '搜索触发词/工具', 'Filter prompt / tool');

      // Activity subbar
      setTxt('subCmdBtn', '命令执行', 'Commands');
      setTxt('subFileBtn', '文件活动', 'Files');
      setPh('actSearch', '筛选命令/程序/路径', 'Filter cmd / program / path');

      // Fleet subbar
      const fkLabels = { all: ['全部', 'All'], delegation: ['委派', 'Delegation'], message: ['消息', 'Messages'], task: ['后台任务', 'Tasks'] };
      document.querySelectorAll('#view-fleet [data-fkind]').forEach((c) => {
        const p = fkLabels[c.dataset.fkind];
        if (p) c.textContent = tr(p[0], p[1]);
      });
      setPh('fleetSearch', '筛选成员/任务/消息', 'Filter agent / task / msg');
    }

    function setUiLang(next, silent = false) {
      __uiLang = next === 'en' ? 'en' : 'zh';
      try { localStorage.setItem(UI_LANG_KEY, __uiLang); } catch {}
      applyStaticI18n();
      state.lastLiveSig = '';
      state.lastCtxSig = '';
      state.lastTurnsSig = '';
      state.lastActSig = '';
      state.lastFleetSig = '';
      if (state.lastData) render(state.lastData);
      if (typeof window.__agyRefreshModalsI18n === 'function') window.__agyRefreshModalsI18n();
      if (!silent) showToast(__uiLang === 'en' ? 'Language switched to English' : '界面语言已切换为简体中文');
    }

    function toggleUiLang() {
      setUiLang(__uiLang === 'zh' ? 'en' : 'zh');
    }
