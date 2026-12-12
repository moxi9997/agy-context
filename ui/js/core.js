    function detectHostConversationId() {
      try {
        const injected =
          typeof window.__ANTIGRAVITY_SIDECAR_CONFIG__ === 'object' &&
          window.__ANTIGRAVITY_SIDECAR_CONFIG__ !== null
            ? window.__ANTIGRAVITY_SIDECAR_CONFIG__
            : null;
        if (injected && typeof injected.conversationId === 'string' && injected.conversationId.trim()) {
          return injected.conversationId.trim();
        }
        const rawSearch =
          typeof window.__ANTIGRAVITY_SIDECAR_SEARCH__ === 'string' && window.__ANTIGRAVITY_SIDECAR_SEARCH__
            ? window.__ANTIGRAVITY_SIDECAR_SEARCH__
            : window.location.search || '';
        const search = rawSearch && !rawSearch.startsWith('?') ? `?${rawSearch}` : rawSearch;
        const cid = new URLSearchParams(search).get('conversationId');
        if (cid && cid.trim()) return cid.trim();
      } catch (_) {}
      return '';
    }

    const HOST_CONVERSATION_ID = detectHostConversationId();

    const state = {
      tab: 'live',
      hostConversationId: HOST_CONVERSATION_ID,
      selectedSession: HOST_CONVERSATION_ID,
      userPinned: Boolean(HOST_CONVERSATION_ID),
      knownRunningIds: new Set(),

      // Live tail
      filterCat: 'all',
      searchQuery: '',
      paused: false,
      autoFollow: true,
      lastMaxIdx: -1,
      unseenCount: 0,
      expandedIdx: new Set(),
      selectedLiveIdx: null,
      liveOrdered: [],

      // Context tab
      viewMode: 'window',
      ctxLimit: 512_000,
      timelineMode: 'total', // 'total' | 'delta'
      timelineGran: 'step', // 'step' | 'turn'
      timelineOverlay: 'dur', // 'dur' | 'tps' | 'cache' | 'none'
      focusedCat: null, // null = overview, or category key
      pinnedTurnIdx: null,
      openBrowserKeys: new Set(),
      openBrowserItemId: null,
      browserRenderMode: 'md', // 'raw' | 'md'
      browserQuery: '',
      browserSort: 'size', // 'size' | 'count' | 'name'
      browserMode: 'full', // 'full' | 'delta'
      browserCompare: 'step', // 'step' | 'turn'
      expandAllDrops: false,
      healthOpen: false,
      roiOpen: false,
      currency: localStorage.getItem('agy_ctx_ccy') || 'USD', // 'USD' | 'CNY'
      pollIntervalMs: 2000,

      // Turns 3-level stats tab
      turnsOrder: 'desc',
      turnsQuery: '',
      openTurns: new Set(),
      openSubsteps: new Set(),
      openGanttTurns: new Set(),
      selectedTurnNum: null,
      selectedSubKey: null,
      turnsListCache: [],

      // Activity tab
      actSub: 'commands', // 'commands' | 'files'
      actQuery: '',
      cmdProgFilter: '',
      openCmdIdx: new Set(),
      selectedCmdIdx: null,
      cmdListCache: [],
      fileOpFilter: 'all', // 'all' | 'read' | 'edit' | 'write' | 'search'
      openFilePaths: new Set(),
      selectedFilePath: null,
      fileListCache: [],
      openDiffKeys: new Set(),
      closedDiffKeys: new Set(),

      // Fleet tab
      fleetKind: 'all', // 'all' | 'delegation' | 'message' | 'task'
      fleetTaskFilter: 'all', // 'all' | 'in_progress' | 'pending' | 'done'
      fleetSelectedEvIdx: null,
      fleetQuery: '',

      // Shared
      inFlight: false,
      lastData: null,
      lastLiveSig: '',
      lastCtxSig: '',
      lastTurnsSig: '',
      lastActSig: '',
      lastFleetSig: '',
      silenceBaseSec: null,
      silenceFetchedAtMs: 0,
      jumpBack: null,
    };

    const $ = (id) => document.getElementById(id);
    const elPulse = $('pulseDot');
    const elSessionWrap = $('sessionWrap');
    const elStatusPill = $('statusPill');
    const elHostBtn = $('hostBtn');
    const elLiveBtn = $('liveBtn');
    const elLblSilence = $('lblSilence');
    const elValStep = $('valStep');
    const elValSilence = $('valSilence');
    const elValCtx = $('valCtx');
    const elValFail = $('valFail');
    const elMSilence = $('mSilence');
    const elMCtx = $('mCtx');
    const elMFail = $('mFail');
    const elAlertBar = $('alertBar');
    const elFeed = $('feed');
    const elLiveInspector = $('liveInspector');
    const elJumpBtn = $('jumpBtn');
    const elFollowBtn = $('followBtn');
    const elPauseBtn = $('pauseBtn');
    const elSearch = $('searchInput');
    const elCtxBody = $('ctxBody');
    const elTurnsBody = $('turnsBody');
    const elTurnsSearch = $('turnsSearch');
    const elActBody = $('actBody');
    const elActSearch = $('actSearch');
    const elFleetBody = $('fleetBody');
    const elFleetSearch = $('fleetSearch');
    const elFooterLeft = $('footerLeft');
    const elFooterRight = $('footerRight');
    const elToast = $('toast');
    const elBackPill = $('backPill');
    const elMainTabs = $('mainTabs');
    const elTabInk = $('tabInk');

    function esc(s) {
      return String(s ?? '')
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    function fmtNum(n) {
      const v = Number(n || 0);
      if (Math.abs(v) >= 1_000_000) return (v / 1_000_000).toFixed(2) + 'M';
      if (Math.abs(v) >= 1_000) return (v / 1_000).toFixed(1) + 'k';
      return String(Math.round(v));
    }

    function fmtPct(r) {
      return (Number(r || 0) * 100).toFixed(1) + '%';
    }

    function fmtCost(usd) {
      const v = Number(usd || 0);
      return state.currency === 'CNY' ? `¥${(v * 7.2).toFixed(2)}` : `$${v.toFixed(2)}`;
    }

    function fmtDuration(sec) {
      if (sec === null || sec === undefined || Number.isNaN(sec)) return '—';
      const s = Math.max(0, Math.floor(sec));
      if (s < 60) return `${s}s`;
      const m = Math.floor(s / 60);
      const rem = s % 60;
      if (m < 60) return `${m}m ${rem}s`;
      const h = Math.floor(m / 60);
      return `${h}h ${m % 60}m`;
    }

    function fmtTime(ts) {
      if (!ts) return '';
      const d = new Date(ts * 1000);
      const pad = (n) => String(n).padStart(2, '0');
      return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
    }

    function showToast(msg) {
      elToast.textContent = msg;
      elToast.classList.add('show');
      clearTimeout(showToast._t);
      showToast._t = setTimeout(() => elToast.classList.remove('show'), 1800);
    }

    function hlEsc(text, query) {
      const raw = String(text ?? '');
      const q = String(query || '').trim();
      if (!q) return esc(raw);
      const toks = q.split(/\s+/).filter((t) => t.length >= 1).slice(0, 5);
      if (!toks.length) return esc(raw);
      try {
        const re = new RegExp(`(${toks.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'gi');
        let out = '';
        let last = 0;
        for (const m of raw.matchAll(re)) {
          const i = m.index ?? 0;
          if (i > last) out += esc(raw.slice(last, i));
          out += `<mark class="hl">${esc(m[0])}</mark>`;
          last = i + m[0].length;
        }
        if (last < raw.length) out += esc(raw.slice(last));
        return out || esc(raw);
      } catch {
        return esc(raw);
      }
    }

    function copyWithFeedback(text, btnEl, toastMsg) {
      const val = String(text ?? '');
      const onDone = () => {
        if (btnEl && btnEl.isConnected) {
          if (!btnEl.dataset.origLabel) btnEl.dataset.origLabel = btnEl.textContent;
          btnEl.textContent = tr('✓ 已复制', '✓ Copied');
          btnEl.classList.add('copied');
          clearTimeout(btnEl._copyTimer);
          btnEl._copyTimer = setTimeout(() => {
            if (!btnEl.isConnected) return;
            btnEl.classList.remove('copied');
            if (btnEl.dataset.origLabel) btnEl.textContent = btnEl.dataset.origLabel;
          }, 1350);
        }
        if (toastMsg) showToast(toastMsg);
      };
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        navigator.clipboard.writeText(val).then(onDone).catch(() => {
          try {
            const ta = document.createElement('textarea');
            ta.value = val;
            ta.style.cssText = 'position:fixed;opacity:0;pointer-events:none';
            document.body.appendChild(ta);
            ta.select();
            document.execCommand('copy');
            ta.remove();
            onDone();
          } catch (_) {}
        });
      }
    }

    function syncTabInk(instant = false) {
      if (!elMainTabs || !elTabInk) return;
      const activeBtn = elMainTabs.querySelector('.tab-btn.active');
      if (!activeBtn) return;
      const w = activeBtn.offsetWidth;
      const x = activeBtn.offsetLeft;
      if (w <= 0) return;
      if (instant) elMainTabs.classList.add('ink-instant');
      elTabInk.style.width = `${w}px`;
      elTabInk.style.transform = `translate3d(${x}px, 0, 0)`;
      elMainTabs.classList.add('has-ink');
      if (instant) {
        requestAnimationFrame(() => elMainTabs.classList.remove('ink-instant'));
      }
    }

    function getActiveScrollPane(tabName) {
      if (tabName === 'context') return elCtxBody.querySelector('.ctx-col-left') || elCtxBody;
      if (tabName === 'turns') return elTurnsBody.querySelector('.turns-list-pane') || elTurnsBody;
      if (tabName === 'activity') return elActBody.querySelector('.act-list-pane') || elActBody;
      if (tabName === 'fleet') return elFleetBody.querySelector('.fleet-col-left') || elFleetBody;
      return elFeed;
    }

    function tabDisplayName(tabName) {
      const m = {
        live: tr('实时流', 'Live Tail'),
        context: tr('上下文', 'Context'),
        turns: tr('统计', 'Turns'),
        fleet: tr('编队', 'Fleet'),
        activity: tr('命令&文件', 'Cmds & Files'),
      };
      return m[tabName] || tabName;
    }

    function pushJumpBack(fromTab) {
      if (!fromTab || fromTab === 'live') return;
      const pane = getActiveScrollPane(fromTab);
      state.jumpBack = { tab: fromTab, scrollTop: pane ? pane.scrollTop : 0 };
      if (elBackPill) {
        elBackPill.textContent = `← ${tr('返回', 'Back to ')}${tabDisplayName(fromTab)}`;
        elBackPill.classList.add('show');
        clearTimeout(pushJumpBack._t);
        pushJumpBack._t = setTimeout(() => hideJumpBack(), 12000);
      }
    }

    function hideJumpBack() {
      state.jumpBack = null;
      if (elBackPill) elBackPill.classList.remove('show');
    }

    function popJumpBack() {
      const jb = state.jumpBack;
      if (!jb) return false;
      hideJumpBack();
      switchTab(jb.tab);
      requestAnimationFrame(() => {
        const pane = getActiveScrollPane(jb.tab);
        if (pane) pane.scrollTop = jb.scrollTop;
      });
      return true;
    }

    function spotlightStepRow(idx) {
      const row = elFeed.querySelector(`.step[data-idx="${idx}"]`);
      if (!row) return;
      row.classList.remove('step-spotlight');
      void row.offsetWidth;
      row.classList.add('step-spotlight');
      setTimeout(() => row.classList.remove('step-spotlight'), 1500);
    }

    function findByData(root, attr, val) {
      if (!root || val === null || val === undefined) return null;
      const target = String(val);
      for (const el of root.querySelectorAll(`[${attr}]`)) {
        if (el.getAttribute(attr) === target) return el;
      }
      return null;
    }

    function capturePaneScroll(pane, anchorEl) {
      if (!pane) return null;
      const snap = { scrollTop: pane.scrollTop, anchorOffset: null };
      if (anchorEl && pane.contains(anchorEl)) {
        snap.anchorOffset = anchorEl.getBoundingClientRect().top - pane.getBoundingClientRect().top;
      }
      return snap;
    }

    function restorePaneScroll(pane, snap, nextAnchorEl) {
      if (!pane || !snap) return;
      pane.scrollTop = snap.scrollTop;
      if (nextAnchorEl && snap.anchorOffset !== null && pane.contains(nextAnchorEl)) {
        const curOffset = nextAnchorEl.getBoundingClientRect().top - pane.getBoundingClientRect().top;
        const delta = curOffset - snap.anchorOffset;
        if (Math.abs(delta) > 0.5) pane.scrollTop += delta;
      }
    }

    function switchTab(name) {
      if (name !== 'live' && state.jumpBack) hideJumpBack();
      state.tab = name;
      document.querySelectorAll('.tab-btn').forEach((b) => b.classList.toggle('active', b.dataset.tab === name));
      document.querySelectorAll('.view').forEach((v) => v.classList.toggle('active', v.id === `view-${name}`));
      syncTabInk(false);
      if (name === 'live' && state.lastData) renderLive(state.lastData, true);
      else if (name === 'context' && state.lastData) renderContext(state.lastData, true);
      else if (name === 'turns' && state.lastData) renderTurns(state.lastData, true);
      else if (name === 'activity' && state.lastData) renderActivity(state.lastData, true);
      else if (name === 'fleet' && state.lastData) renderFleet(state.lastData, true);
    }

    function currentSilenceSeconds() {
      if (state.silenceBaseSec === null) return null;
      const delta = Math.max(0, Math.floor((Date.now() - state.silenceFetchedAtMs) / 1000));
      return state.silenceBaseSec + delta;
    }

    function updateSilenceDisplay() {
      const data = state.lastData;
      if (!data || !data.active || !data.stats) {
        elLblSilence.textContent = tr('静默时长', 'Silence');
        elValSilence.textContent = '—';
        elMSilence.className = 'metric';
        return;
      }
      const isRunning = Boolean(data.session && data.session.is_running);
      if (!isRunning) {
        elLblSilence.textContent = tr('结束于', 'Ended');
        elValSilence.textContent = fmtTime(data.stats.db_mtime) || tr('已结束', 'Idle');
        elMSilence.className = 'metric';
        elPulse.className = 'pulse-dot done';
        return;
      }
      elLblSilence.textContent = tr('静默时长', 'Silence');
      const sec = currentSilenceSeconds();
      elValSilence.textContent = fmtDuration(sec);
      elMSilence.className = 'metric';
      if (sec >= 90) elMSilence.classList.add('danger');
      else if (sec >= 30) elMSilence.classList.add('warn');
      else elMSilence.classList.add('ok');

      const steps = data.steps || [];
      const latestStep = steps.length ? steps[steps.length - 1] : null;
      const latestIsErr = latestStep && latestStep.step_type === 17;
      elPulse.className = 'pulse-dot';
      if (latestIsErr || sec >= 90) elPulse.classList.add('danger');
      else if (sec >= 30) elPulse.classList.add('warn');
      else elPulse.classList.add('live');
    }

    function renderSessionHeader(data) {
      const sessions = data.sessions || [];
      const current = data.session;
      if (!data.active || !current) {
        elSessionWrap.innerHTML = `<span class="session-title" style="color:var(--text-muted)">暂无会话记录</span>`;
        elStatusPill.style.display = 'none';
        elHostBtn.style.display = 'none';
        elLiveBtn.style.display = 'none';
        return;
      }

      const isRunning = Boolean(current.is_running);
      elStatusPill.style.display = 'inline-block';
      elStatusPill.className = `status-pill ${isRunning ? 'running' : 'idle'}`;
      elStatusPill.textContent = isRunning ? tr('运行中', 'Running') : tr('已结束', 'Idle');

      const viewingOtherThanHost = Boolean(
        state.hostConversationId && current.conversation_id !== state.hostConversationId
      );
      elHostBtn.style.display = viewingOtherThanHost ? 'inline-block' : 'none';
      elLiveBtn.style.display = (!state.hostConversationId && !isRunning && data.has_running) ? 'inline-block' : 'none';

      if (sessions.length > 1) {
        const existingSelect = elSessionWrap.querySelector('select');
        const sig = sessions.map((s) => `${s.conversation_id}:${s.is_running ? 1 : 0}:${s.title}`).join('|');
        if (!existingSelect || existingSelect.dataset.sig !== sig) {
          const running = sessions.filter((s) => s.is_running);
          const finished = sessions.filter((s) => !s.is_running);
          const renderOpt = (s) => {
            const sel = s.conversation_id === current.conversation_id ? ' selected' : '';
            const prefix = s.is_running ? '● ' : '○ ';
            const hostTag = state.hostConversationId && s.conversation_id === state.hostConversationId ? '[本会话] ' : '';
            return `<option value="${esc(s.conversation_id)}"${sel}>${prefix}${hostTag}${esc(s.title)} (#${s.step_count})</option>`;
          };
          let inner = '';
          if (running.length) inner += `<optgroup label="运行中 (${running.length})">${running.map(renderOpt).join('')}</optgroup>`;
          if (finished.length) inner += `<optgroup label="最近历史 (${finished.length})">${finished.map(renderOpt).join('')}</optgroup>`;
          elSessionWrap.innerHTML = `<select class="session-select" data-sig="${esc(sig)}" title="默认显示当前窗口会话，也可切换到其他会话">${inner}</select>`;
          elSessionWrap.querySelector('select').addEventListener('change', (e) => {
            selectSession(e.target.value, true);
          });
        } else if (existingSelect.value !== current.conversation_id) {
          existingSelect.value = current.conversation_id;
        }
      } else {
        const hostTag = state.hostConversationId && current.conversation_id === state.hostConversationId ? '[本会话] ' : '';
        elSessionWrap.innerHTML = `<span class="session-title" title="${esc(current.title)}">${hostTag}${esc(current.title)}</span>`;
      }
    }

    function selectSession(cid, pinned = true) {
      state.selectedSession = cid;
      state.userPinned = pinned;
      state.lastMaxIdx = -1;
      state.unseenCount = 0;
      state.expandedIdx.clear();
      state.selectedLiveIdx = null;
      state.cmdProgFilter = '';
      state.openCmdIdx.clear();
      state.selectedCmdIdx = null;
      state.openFilePaths.clear();
      state.selectedFilePath = null;
      state.fileListCache = [];
      state.openDiffKeys.clear();
      state.closedDiffKeys.clear();
      state.expandAllDrops = false;
      state.healthOpen = false;
      state.pinnedTurnIdx = null;
      state.openTurns.clear();
      state.openSubsteps.clear();
      state.openGanttTurns.clear();
      state.selectedTurnNum = null;
      state.selectedSubKey = null;
      state.turnsListCache = [];
      state.lastLiveSig = '';
      state.lastCtxSig = '';
      state.lastTurnsSig = '';
      state.lastActSig = '';
      state.lastFleetSig = '';
      fetchActivity();
    }

    function openConversationInHost(cid) {
      if (window.sidecar && window.sidecar.ui && typeof window.sidecar.ui.toggleConversation === 'function') {
        window.sidecar.ui.toggleConversation(cid);
        showToast('正在跳转会话…');
      } else {
        selectSession(cid, true);
        switchTab('live');
      }
    }

