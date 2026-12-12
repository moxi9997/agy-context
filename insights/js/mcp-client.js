/**
 * AGY Context — Global Insights Reactive State, Event Binding & MCP App Client Bootstrap.
 * Manages MCP App JSON-RPC lifecycle (`ui/initialize`, `tool-result`, `tools/call`) and scroll-anchored rendering.
 */

var appState = {
  range: '30d',
  onlyStarred: false,
  selectedTag: '',
  noteModalCid: '',
  analytics: null,
  selectedDate: '',
  selectedWs: 'all',
  sortBy: 'recent',
  searchQuery: '',
  loadingRange: false,
  activeSessionId: '',
  sessionData: null,
  loadingSession: false,
  subTab: 'stats',
  pinnedTurnIdx: null,
  openBrowserKeys: new Set(['tool']),
  turnsOrder: 'desc',
  openTurns: new Set(),
  openSubsteps: new Set(),
  fleetFilter: 'all',
  selectedEventIdx: null,
  actMode: 'commands',
  progFilter: '',
  openCmdIdx: new Set(),
  openFilePaths: new Set(),
  openGanttTurns: new Set(),
  prefsOpen: false,
  cmdkOpen: false,
  cmdkQuery: '',
  cmdkIdx: 0,
  budgetEditOpen: false,
  budgetCfg: null,
  compareOpen: false,
  compareA: '',
  compareB: '',
  compareData: null,
  compareLoading: false,
  compareCopied: false,
  reportModalOpen: false,
  reportRedact: true,
  reportCopied: false,
  advisorOpen: false,
  roiOpen: false,
  ruleCopied: false,
};

// `Fd`, `Fv`, `Hv` are imported verbatim from `insights/vendor/mcp-ext-apps.js`
const mcpClient = new Fd({ name: 'AGY Context', version: '3.3.0' }, {});

// Compatibility aliases for sibling insights/js modules
var C = appState;
const Zr = mcpClient;

function findAppAttr(root, attr, val) {
  if (!root || val === null || val === undefined) return null;
  const target = String(val);
  for (const el of root.querySelectorAll(`[${attr}]`)) {
    if (el.getAttribute(attr) === target) return el;
  }
  return null;
}

function applyAppThemePref() {
  const pref = appState.themePref || 'auto';
  const eff =
    pref === 'dark' || pref === 'light'
      ? pref
      : appState.hostTheme || (window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark');
  document.documentElement.dataset.theme = eff;
  document.documentElement.style.colorScheme = eff;
}

async function runCrossSearchApp() {
  const q = String(appState.xSearchQuery || '').trim();
  if (!q) {
    appState.xSearchRes = null;
    renderApp();
    return;
  }
  appState.xSearchLoading = true;
  renderApp();
  try {
    const res = await mcpClient.callServerTool({
      name: 'search_sessions',
      arguments: {
        query: q,
        kind: appState.xSearchKind || 'all',
        range: appState.range || '30d',
        limit: 40,
      },
    });
    if (res?.structuredContent) appState.xSearchRes = res.structuredContent;
  } catch (err) {
    console.error(err);
  }
  appState.xSearchLoading = false;
  renderApp();
}

function renderApp(anchorSpec) {
  const root = document.getElementById('root');
  const oldWrap = root.querySelector('.wrap, .inline-wrap');
  const oldScroll = oldWrap ? oldWrap.scrollTop : 0;
  const oldCb = root.querySelector('.cb-body');
  const oldCbScroll = oldCb ? oldCb.scrollTop : 0;
  const oldAnchor = anchorSpec ? findAppAttr(root, anchorSpec.attr, anchorSpec.val) : null;
  const anchorOff =
    oldWrap && oldAnchor && oldWrap.contains(oldAnchor)
      ? oldAnchor.getBoundingClientRect().top - oldWrap.getBoundingClientRect().top
      : null;

  if (appState.inlineData) {
    root.innerHTML = renderInlineContext(appState.inlineData);
  } else {
    root.innerHTML =
      (appState.compareOpen ? renderCompareView() : appState.activeSessionId ? renderSessionDetailView() : renderGlobalOverview()) +
      renderUpdModal() +
      renderReportModal() +
      renderAppPaletteModal() +
      renderSessionNoteModal();
  }
  bindAppEvents();

  const newWrap = root.querySelector('.wrap, .inline-wrap');
  const newCb = root.querySelector('.cb-body');
  if (newWrap && oldScroll > 0) newWrap.scrollTop = oldScroll;
  if (newCb && oldCbScroll > 0) newCb.scrollTop = oldCbScroll;
  if (newWrap && anchorSpec && anchorOff !== null) {
    const na = findAppAttr(root, anchorSpec.attr, anchorSpec.val);
    if (na && newWrap.contains(na)) {
      const delta = na.getBoundingClientRect().top - newWrap.getBoundingClientRect().top - anchorOff;
      if (Math.abs(delta) > 0.5) newWrap.scrollTop += delta;
    }
  }
}

function bindAppEvents() {
  document.querySelectorAll('[data-range]').forEach((el) => el.addEventListener('click', () => loadAnalyticsRange(el.dataset.range)));
  document.getElementById('btnRefreshGlobal')?.addEventListener('click', () => loadAnalyticsRange(appState.range));

  document.getElementById('btnToggleThemeApp')?.addEventListener('click', () => {
    const cur = appState.themePref || 'auto';
    appState.themePref = cur === 'auto' ? 'dark' : cur === 'dark' ? 'light' : 'auto';
    applyAppThemePref();
    renderApp();
  });

  document.getElementById('btnAppPrefs')?.addEventListener('click', (ev) => {
    ev.stopPropagation();
    appState.prefsOpen = !appState.prefsOpen;
    renderApp();
  });
  document.querySelectorAll('[data-apref-theme]').forEach((b) =>
    b.addEventListener('click', (ev) => {
      ev.stopPropagation();
      appState.themePref = b.dataset.aprefTheme;
      applyAppThemePref();
      renderApp();
    }),
  );
  document.querySelectorAll('[data-apref-lang]').forEach((b) =>
    b.addEventListener('click', (ev) => {
      ev.stopPropagation();
      setAppLang(b.dataset.aprefLang);
      renderApp();
    }),
  );
  document.querySelectorAll('[data-apref-ccy]').forEach((b) =>
    b.addEventListener('click', (ev) => {
      ev.stopPropagation();
      appState.ccy = b.dataset.aprefCcy;
      renderApp();
    }),
  );

  document.getElementById('btnToggleBudgetEdit')?.addEventListener('click', () => {
    appState.budgetEditOpen = !appState.budgetEditOpen;
    renderApp();
  });
  document.getElementById('btnSaveBudget')?.addEventListener('click', () => {
    const next = {
      enabled: Boolean(document.getElementById('chkBudgetOn')?.checked),
      today: Math.max(0, Number(document.getElementById('inpBudToday')?.value || 0)),
      '7d': Math.max(0, Number(document.getElementById('inpBud7d')?.value || 0)),
      '30d': Math.max(0, Number(document.getElementById('inpBud30d')?.value || 0)),
    };
    appState.budgetCfg = next;
    saveBudgetCfg(next);
    appState.budgetEditOpen = false;
    renderApp();
  });

  document.querySelectorAll('[data-app-gantt]').forEach((g) =>
    g.addEventListener('click', () => {
      const n = Number(g.dataset.appGantt);
      if (appState.openGanttTurns.has(n)) appState.openGanttTurns.delete(n);
      else appState.openGanttTurns.add(n);
      renderApp({ attr: 'data-app-gantt', val: n });
    }),
  );

  document.getElementById('btnToggleLangApp')?.addEventListener('click', () => {
    toggleAppLang();
    renderApp();
  });

  document.getElementById('btnOpenCompare')?.addEventListener('click', () => {
    const ss = appState.analytics?.sessions || [];
    if (!appState.compareA && ss[0]) appState.compareA = ss[0].conversation_id;
    if (!appState.compareB && ss[1]) appState.compareB = ss[1].conversation_id;
    appState.compareOpen = true;
    if (appState.compareA && appState.compareB) runCompareApp(appState.compareA, appState.compareB);
    else renderApp();
  });
  document.getElementById('btnCloseCompare')?.addEventListener('click', () => {
    appState.compareOpen = false;
    renderApp();
  });
  document.getElementById('btnRunCompare')?.addEventListener('click', () => {
    const sa = document.getElementById('selCompareA')?.value || '';
    const sb = document.getElementById('selCompareB')?.value || '';
    runCompareApp(sa, sb);
  });
  document.getElementById('btnSwapCompare')?.addEventListener('click', () => {
    const tmp = appState.compareA;
    appState.compareA = appState.compareB;
    appState.compareB = tmp;
    runCompareApp(appState.compareA, appState.compareB);
  });
  document.getElementById('btnCopyCompareMd')?.addEventListener('click', () => {
    const md = buildCompareMarkdown(appState.compareData);
    if (md && navigator.clipboard) {
      navigator.clipboard
        .writeText(md)
        .then(() => {
          appState.compareCopied = true;
          renderApp();
          setTimeout(() => {
            appState.compareCopied = false;
            renderApp();
          }, 1500);
        })
        .catch(() => {});
    }
  });
  document.querySelectorAll('[data-pick-cmp]').forEach((btn) =>
    btn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      const id = btn.dataset.pickCmp;
      if (appState.compareA === id) {
        appState.compareA = '';
        renderApp();
        return;
      }
      if (appState.compareB === id) {
        appState.compareB = '';
        renderApp();
        return;
      }
      if (!appState.compareA) {
        appState.compareA = id;
        renderApp();
        return;
      }
      appState.compareB = id;
      runCompareApp(appState.compareA, appState.compareB);
    }),
  );

  document.getElementById('btnOpenReport')?.addEventListener('click', () => {
    appState.reportModalOpen = true;
    appState.reportCopied = false;
    renderApp();
  });
  document.getElementById('btnCloseRpt')?.addEventListener('click', () => {
    appState.reportModalOpen = false;
    renderApp();
  });
  document.getElementById('btnAppCmdk')?.addEventListener('click', () => {
    appState.cmdkOpen = true;
    appState.cmdkQuery = '';
    appState.cmdkIdx = 0;
    renderApp();
  });

  if (typeof bindAppPaletteEvents === 'function') bindAppPaletteEvents();
  if (typeof bindNotesEvents === 'function') bindNotesEvents();
  if (typeof bindAdvisorAndRoiEvents === 'function') bindAdvisorAndRoiEvents();

  const rptBg = document.getElementById('rptBackdrop');
  rptBg?.addEventListener('click', (ev) => {
    if (ev.target === rptBg) {
      appState.reportModalOpen = false;
      renderApp();
    }
  });
  const chkRpt = document.getElementById('chkRptRedact');
  chkRpt?.addEventListener('change', () => {
    appState.reportRedact = chkRpt.checked;
    renderApp();
  });
  document.getElementById('btnCopyRptMd')?.addEventListener('click', () => {
    const md = buildPeriodReportMarkdown(appState.analytics, { redact: appState.reportRedact !== false });
    if (navigator.clipboard) {
      navigator.clipboard
        .writeText(md)
        .then(() => {
          appState.reportCopied = true;
          renderApp();
          setTimeout(() => {
            appState.reportCopied = false;
            renderApp();
          }, 1600);
        })
        .catch(() => {});
    }
  });
  document.getElementById('btnDlRptMd')?.addEventListener('click', () => {
    const md = buildPeriodReportMarkdown(appState.analytics, { redact: appState.reportRedact !== false });
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `agy-context-report-${appState.range || '7d'}.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  document.getElementById('btnExportMdApp')?.addEventListener('click', () => {
    const md = buildAppMarkdown(appState.sessionData);
    if (md && navigator.clipboard) {
      navigator.clipboard
        .writeText(md)
        .then(() => {
          appState.exportDone = true;
          renderApp();
          setTimeout(() => {
            appState.exportDone = false;
            renderApp();
          }, 1600);
        })
        .catch(() => {});
    }
  });

  const xIn = document.getElementById('crossSearchInput');
  xIn?.addEventListener('input', () => {
    appState.xSearchQuery = xIn.value;
  });
  xIn?.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter') {
      ev.preventDefault();
      runCrossSearchApp();
    }
  });
  document.getElementById('btnRunCrossSearch')?.addEventListener('click', () => runCrossSearchApp());
  document.getElementById('btnClrCrossSearch')?.addEventListener('click', () => {
    appState.xSearchQuery = '';
    appState.xSearchRes = null;
    renderApp();
  });
  document.querySelectorAll('[data-xkind]').forEach((a) =>
    a.addEventListener('click', () => {
      appState.xSearchKind = a.dataset.xkind;
      if (appState.xSearchQuery) runCrossSearchApp();
      else renderApp();
    }),
  );
  document.querySelectorAll('[data-open-hit]').forEach((a) =>
    a.addEventListener('click', () => {
      const k = a.dataset.hitKind;
      appState.subTab = k === 'command' || k === 'file' ? 'activity' : 'live';
      appState.actMode = k === 'file' ? 'files' : 'commands';
      openSessionDetail(a.dataset.openHit);
    }),
  );

  document.getElementById('btnOpenUpdate')?.addEventListener('click', () => {
    appState.updModalOpen = true;
    renderApp();
    if (!appState.upd) doCheckUpdApp();
  });
  document.getElementById('btnCloseUpd')?.addEventListener('click', () => {
    appState.updModalOpen = false;
    renderApp();
  });
  const updBg = document.getElementById('updBackdrop');
  updBg?.addEventListener('click', (ev) => {
    if (ev.target === updBg) {
      appState.updModalOpen = false;
      renderApp();
    }
  });
  document.getElementById('btnDoCheckUpd')?.addEventListener('click', () => doCheckUpdApp());
  document.getElementById('btnDoApplyUpd')?.addEventListener('click', () => doApplyUpdApp());

  document.querySelectorAll('[data-date]').forEach((a) =>
    a.addEventListener('click', () => {
      const d = a.dataset.date;
      appState.selectedDate = appState.selectedDate === d ? '' : d;
      renderApp();
    }),
  );
  document.getElementById('btnClrDate')?.addEventListener('click', () => {
    appState.selectedDate = '';
    renderApp();
  });
  document.querySelectorAll('[data-ws]').forEach((a) =>
    a.addEventListener('click', () => {
      appState.selectedWs = a.dataset.ws;
      renderApp();
    }),
  );
  document.querySelectorAll('[data-sort]').forEach((a) =>
    a.addEventListener('click', () => {
      appState.sortBy = a.dataset.sort;
      renderApp();
    }),
  );

  const gSearch = document.getElementById('globalSearch');
  gSearch?.addEventListener('input', () => {
    appState.searchQuery = gSearch.value;
    renderApp();
    const nx = document.getElementById('globalSearch');
    if (nx) {
      nx.focus();
      nx.setSelectionRange(nx.value.length, nx.value.length);
    }
  });

  document.querySelectorAll('[data-open-session]').forEach((a) =>
    a.addEventListener('click', () => {
      appState.compareOpen = false;
      openSessionDetail(a.dataset.openSession);
    }),
  );
  document.getElementById('btnBackOverview')?.addEventListener('click', () => {
    appState.activeSessionId = '';
    appState.sessionData = null;
    renderApp();
  });
  document.getElementById('btnReloadSession')?.addEventListener('click', () => openSessionDetail(appState.activeSessionId));

  const auxSel = document.getElementById('auxSessionSel');
  auxSel?.addEventListener('change', () => openSessionDetail(auxSel.value));

  document.querySelectorAll('[data-stab]').forEach((a) =>
    a.addEventListener('click', () => {
      appState.subTab = a.dataset.stab;
      renderApp();
    }),
  );
  document.querySelectorAll('[data-toggle-turn]').forEach((a) =>
    a.addEventListener('click', () => {
      const n = Number(a.dataset.toggleTurn);
      if (appState.openTurns.has(n)) appState.openTurns.delete(n);
      else appState.openTurns.add(n);
      renderApp({ attr: 'data-toggle-turn', val: n });
    }),
  );
  document.querySelectorAll('[data-toggle-sub]').forEach((a) =>
    a.addEventListener('click', (ev) => {
      ev.stopPropagation();
      const k = a.dataset.toggleSub;
      if (appState.openSubsteps.has(k)) appState.openSubsteps.delete(k);
      else appState.openSubsteps.add(k);
      renderApp({ attr: 'data-toggle-sub', val: k });
    }),
  );
  document.querySelectorAll('[data-torder]').forEach((a) =>
    a.addEventListener('click', () => {
      appState.turnsOrder = a.dataset.torder;
      renderApp();
    }),
  );
  document.getElementById('btnToggleAllTurns')?.addEventListener('click', () => {
    if (appState.openTurns.size > 0) {
      appState.openTurns.clear();
      appState.openSubsteps.clear();
    } else {
      (appState.sessionData?.user_turns || []).forEach((t) => appState.openTurns.add(t.turn_num));
    }
    renderApp();
  });

  document.querySelectorAll('[data-cb]').forEach((a) =>
    a.addEventListener('click', () => {
      const k = a.dataset.cb;
      if (appState.openBrowserKeys.has(k)) {
        appState.openBrowserKeys.delete(k);
        if (appState.focusedCat === k) appState.focusedCat = null;
      } else {
        appState.openBrowserKeys.clear();
        appState.openBrowserKeys.add(k);
        appState.focusedCat = k;
        appState.openCbItemId = null;
        appState.cbQuery = '';
      }
      renderApp({ attr: 'data-cb', val: k });
    }),
  );
  document.querySelectorAll('[data-focus-cat]').forEach((a) =>
    a.addEventListener('click', () => {
      const k = a.dataset.focusCat;
      if (appState.focusedCat === k) {
        appState.focusedCat = null;
      } else {
        appState.focusedCat = k;
        appState.openBrowserKeys.clear();
        appState.openBrowserKeys.add(k);
      }
      renderApp({ attr: 'data-cb', val: k });
    }),
  );

  document.getElementById('btnAppTlOvAll')?.addEventListener('click', () => {
    appState.focusedCat = null;
    renderApp();
  });
  document.getElementById('btnAppClrF')?.addEventListener('click', () => {
    appState.focusedCat = null;
    renderApp();
  });
  document.querySelectorAll('[data-tlov]').forEach((a) =>
    a.addEventListener('click', () => {
      appState.tlOv = appState.tlOv === a.dataset.tlov ? 'none' : a.dataset.tlov;
      renderApp();
    }),
  );
  document.querySelectorAll('[data-tlgran]').forEach((a) =>
    a.addEventListener('click', () => {
      appState.tlGran = a.dataset.tlgran;
      renderApp();
    }),
  );
  document.querySelectorAll('[data-tlmode]').forEach((a) =>
    a.addEventListener('click', () => {
      appState.tlMode = a.dataset.tlmode;
      renderApp();
    }),
  );
  document.querySelectorAll('[data-cbmode]').forEach((a) =>
    a.addEventListener('click', () => {
      appState.cbMode = a.dataset.cbmode;
      renderApp();
    }),
  );
  document.querySelectorAll('[data-cbcmp]').forEach((a) =>
    a.addEventListener('click', () => {
      appState.cbCmp = a.dataset.cbcmp;
      renderApp();
    }),
  );
  document.querySelectorAll('[data-diagcopy]').forEach((a) =>
    a.addEventListener('click', () => {
      navigator.clipboard?.writeText(a.dataset.diagcopy).catch(() => {});
    }),
  );
  document.getElementById('btnToggleCcy')?.addEventListener('click', () => {
    appState.ccy = appState.ccy === 'CNY' ? 'USD' : 'CNY';
    renderApp();
  });

  document.querySelectorAll('[data-cbsort]').forEach((a) =>
    a.addEventListener('click', (ev) => {
      ev.stopPropagation();
      appState.cbSort = a.dataset.cbsort;
      renderApp();
    }),
  );
  document.querySelectorAll('[data-cbitem]').forEach((a) =>
    a.addEventListener('click', () => {
      const id = a.dataset.cbitem;
      appState.openCbItemId = appState.openCbItemId === id ? null : id;
      renderApp({ attr: 'data-cbitem', val: id });
    }),
  );
  document.querySelectorAll('[data-cbrm]').forEach((a) =>
    a.addEventListener('click', (ev) => {
      ev.stopPropagation();
      appState.cbRmode = a.dataset.cbrm;
      renderApp();
    }),
  );
  document.querySelectorAll('[data-cbcopy]').forEach((a) =>
    a.addEventListener('click', (ev) => {
      ev.stopPropagation();
      const id = a.dataset.cbcopy;
      const cats = (appState.inlineData || appState.sessionData)?.context?.browser_categories || [];
      let txt = '';
      for (const c of cats) {
        const hit = (c.items || []).find((it) => (it.id || `${c.key}-${it.step_idx || it.idx}`) === id);
        if (hit) {
          txt = hit.content || hit.preview || '';
          break;
        }
      }
      if (txt) navigator.clipboard?.writeText(txt).catch(() => {});
    }),
  );

  const inSel = document.getElementById('inlineStepSel');
  inSel?.addEventListener('change', () => {
    appState.pinnedTurnIdx = inSel.value === 'latest' ? null : Number(inSel.value);
    renderApp();
  });
  document.querySelectorAll('[data-inlim]').forEach((a) =>
    a.addEventListener('click', () => {
      appState.inlineCtxLimit = Number(a.dataset.inlim);
      renderApp();
    }),
  );
  document.getElementById('btnInlineRefresh')?.addEventListener('click', async () => {
    if (appState.inlineLoading) return;
    appState.inlineLoading = true;
    renderApp();
    try {
      const sid = appState.inlineData?.session?.conversation_id || '';
      const r = await mcpClient.callServerTool({
        name: 'get_session_detail',
        arguments: { session: sid, limit: 40, view: 'window', ctx_limit: appState.inlineCtxLimit || 512e3 },
      });
      if (r?.structuredContent) {
        appState.inlineData = { ...r.structuredContent, _surface: appState.inlineData?._surface || 'aux_context' };
      }
    } catch {
      // ignore transient inline refresh errors
    }
    appState.inlineLoading = false;
    renderApp();
  });

  const cbs = document.getElementById('cbSearchApp');
  cbs?.addEventListener('input', () => {
    appState.cbQuery = cbs.value;
    const pos = cbs.selectionStart;
    renderApp();
    const nx = document.getElementById('cbSearchApp');
    if (nx) {
      nx.focus();
      nx.setSelectionRange(pos, pos);
    }
  });

  document.querySelectorAll('.ctx-tl-hit').forEach((a) =>
    a.addEventListener('click', () => {
      const ti = Number(a.dataset.ti);
      appState.pinnedTurnIdx = appState.pinnedTurnIdx === ti ? null : ti;
      renderApp();
    }),
  );
  document.querySelectorAll('[data-ev]').forEach((a) =>
    a.addEventListener('click', () => {
      appState.selectedEventIdx = Number(a.dataset.ev);
      renderApp({ attr: 'data-ev', val: a.dataset.ev });
    }),
  );
  document.querySelectorAll('[data-amode]').forEach((a) =>
    a.addEventListener('click', () => {
      appState.actMode = a.dataset.amode;
      renderApp();
    }),
  );
  document.querySelectorAll('[data-cmdidx]').forEach((a) =>
    a.addEventListener('click', (ev) => {
      if (ev.target.closest('.l-code')) return;
      const idx = Number(a.dataset.cmdidx);
      if (appState.openCmdIdx.has(idx)) appState.openCmdIdx.delete(idx);
      else appState.openCmdIdx.add(idx);
      renderApp({ attr: 'data-cmdidx', val: idx });
    }),
  );
  document.querySelectorAll('[data-fpath]').forEach((a) =>
    a.addEventListener('click', () => {
      const fp = a.getAttribute('data-fpath');
      if (appState.openFilePaths.has(fp)) appState.openFilePaths.delete(fp);
      else appState.openFilePaths.add(fp);
      renderApp({ attr: 'data-fpath', val: fp });
    }),
  );
}

async function loadAnalyticsRange(range) {
  appState.range = range;
  appState.loadingRange = true;
  renderApp();
  try {
    const res = await mcpClient.callServerTool({
      name: 'get_global_insights',
      arguments: { range },
    });
    if (res?.structuredContent) appState.analytics = res.structuredContent;
  } catch (err) {
    console.error(err);
  }
  appState.loadingRange = false;
  renderApp();
}

async function openSessionDetail(sessionId) {
  appState.activeSessionId = sessionId;
  appState.loadingSession = true;
  appState.openTurns.clear();
  appState.openSubsteps.clear();
  appState.openGanttTurns.clear();
  appState.openCmdIdx.clear();
  appState.openFilePaths.clear();
  renderApp();
  try {
    const res = await mcpClient.callServerTool({
      name: 'get_session_detail',
      arguments: { session: sessionId, limit: 200, view: 'window', ctx_limit: 512e3 },
    });
    if (res?.structuredContent) {
      appState.sessionData = res.structuredContent;
      const turns = appState.sessionData.user_turns || [];
      if (turns.length) appState.openTurns.add(turns[turns.length - 1].turn_num);
    }
  } catch (err) {
    console.error(err);
  }
  appState.loadingSession = false;
  renderApp();
}

async function pollActiveSession(sessionId) {
  try {
    const res = await mcpClient.callServerTool({
      name: 'get_session_detail',
      arguments: { session: sessionId, limit: 200, view: 'window', ctx_limit: 512e3 },
    });
    if (res?.structuredContent && appState.activeSessionId === sessionId) {
      appState.sessionData = { ...res.structuredContent, plugin_meta: appState.sessionData?.plugin_meta };
      renderApp();
    }
  } catch {
    // ignore transient poll failures
  }
}

// Compatibility aliases for sibling insights/js modules
const Ie = renderApp;
const vz = loadAnalyticsRange;
const _z = openSessionDetail;

mcpClient.ontoolinput = () => {};
mcpClient.ontoolresult = (ev) => {
  const sc = ev?.structuredContent;
  if (!sc) return;
  if (sc._surface === 'aux_workbench') {
    appState.inlineData = null;
    appState.auxWorkbench = true;
    document.documentElement.classList.remove('inline-mode');
    document.body.classList.remove('inline-mode');
    appState.activeSessionId = sc.session?.conversation_id || 'current';
    appState.sessionData = sc;
    appState.subTab = sc.default_tab || 'context';
    appState.openTurns.clear();
    appState.openSubsteps.clear();
    const uts = sc.user_turns || [];
    if (uts.length) appState.openTurns.add(uts[uts.length - 1].turn_num);
    renderApp();
    return;
  }
  if (sc._surface === 'inline' || sc._surface === 'aux_context') {
    const isIn = sc._surface === 'inline';
    appState.auxWorkbench = false;
    document.documentElement.classList.toggle('inline-mode', isIn);
    document.body.classList.toggle('inline-mode', isIn);
    appState.inlineData = sc;
    appState.inlineCtxLimit = sc.context?.target_limit || 512e3;
    renderApp();
    return;
  }
  appState.inlineData = null;
  appState.auxWorkbench = false;
  document.documentElement.classList.remove('inline-mode');
  document.body.classList.remove('inline-mode');
  appState.analytics = sc;
  appState.range = sc.range || '7d';
  renderApp();
};

mcpClient.onhostcontextchanged = (ctx) => {
  if (ctx?.theme) {
    appState.hostTheme = ctx.theme;
    if (!appState.themePref || appState.themePref === 'auto') Fv(ctx.theme);
  }
  if (ctx?.styles?.variables) Hv(ctx.styles.variables);
};

async function bootstrapMcpApp() {
  await mcpClient.connect();
  const hostCtx = mcpClient.getHostContext();
  if (hostCtx?.theme) {
    appState.hostTheme = hostCtx.theme;
    if (!appState.themePref || appState.themePref === 'auto') Fv(hostCtx.theme);
  }
  if (hostCtx?.styles?.variables) Hv(hostCtx.styles.variables);
  setInterval(() => {
    if (appState.activeSessionId && !appState.loadingSession) {
      pollActiveSession(appState.activeSessionId);
    }
  }, 5000);
}

document.addEventListener('click', (ev) => {
  if (appState.prefsOpen && !ev.target.closest('.app-prefs-anchor')) {
    appState.prefsOpen = false;
    renderApp();
  }
});

document.addEventListener('keydown', (ev) => {
  if ((ev.metaKey || ev.ctrlKey) && ev.key.toLowerCase() === 'k') {
    ev.preventDefault();
    appState.cmdkOpen = !appState.cmdkOpen;
    appState.cmdkQuery = '';
    appState.cmdkIdx = 0;
    renderApp();
    return;
  }
  if (ev.key === 'Escape') {
    if (appState.cmdkOpen || appState.prefsOpen || appState.reportModalOpen || appState.updModalOpen || appState.noteModalCid) {
      appState.cmdkOpen = false;
      appState.prefsOpen = false;
      appState.reportModalOpen = false;
      appState.updModalOpen = false;
      appState.noteModalCid = '';
      renderApp();
      return;
    }
    const tag = (ev.target?.tagName || '').toUpperCase();
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (appState.compareOpen) {
      appState.compareOpen = false;
      renderApp();
      return;
    }
    if (appState.activeSessionId) {
      appState.activeSessionId = '';
      renderApp();
    }
  }
});

bootstrapMcpApp();
