    // ---------- MAIN RENDER ----------
    function render(data) {
      if (state.lastData && state.layoutTransitionUntil && Date.now() < state.layoutTransitionUntil) {
        state.deferredRenderData = data;
        if (!state.deferredRenderTimer) {
          const waitMs = Math.max(30, state.layoutTransitionUntil - Date.now() + 16);
          state.deferredRenderTimer = setTimeout(() => {
            state.deferredRenderTimer = null;
            const pending = state.deferredRenderData;
            state.deferredRenderData = null;
            if (pending) render(pending);
          }, waitMs);
        }
        return;
      }
      const sessions = data.sessions || [];
      const currentRunningIds = new Set(sessions.filter((s) => s.is_running).map((s) => s.conversation_id));

      if (!state.hostConversationId && (state.knownRunningIds.size > 0 || (data.session && !data.session.is_running))) {
        const newlyStarted = sessions.find((s) => s.is_running && !state.knownRunningIds.has(s.conversation_id));
        if (newlyStarted && (!state.userPinned || (data.session && !data.session.is_running))) {
          state.knownRunningIds = currentRunningIds;
          if (!data.session || data.session.conversation_id !== newlyStarted.conversation_id) {
            selectSession(newlyStarted.conversation_id, false);
            return;
          }
        }
      }
      state.knownRunningIds = currentRunningIds;

      if (data.active && data.session && !state.selectedSession) {
        state.selectedSession = data.session.conversation_id;
      }

      const prevMax = state.lastMaxIdx;
      const newMax = data?.stats?.latest_step ?? -1;
      if (prevMax >= 0 && newMax > prevMax) state.unseenCount += (newMax - prevMax);
      state.lastMaxIdx = newMax;
      state.lastData = data;

      renderSessionHeader(data);

      if (data.active && data.stats) {
        const stats = data.stats;
        const ctx = data.context;
        const isRunning = Boolean(data.session && data.session.is_running);

        elValStep.textContent = `#${stats.latest_step}`;
        state.silenceBaseSec = stats.silence_seconds;
        state.silenceFetchedAtMs = Date.now();
        updateSilenceDisplay();

        // Context KPI
        if (ctx && ctx.available && ctx.active_context_tokens > 0) {
          elValCtx.textContent = `${ctx.usage_pct}% · ${fmtNum(ctx.active_context_tokens)}`;
          elMCtx.className = 'metric clickable ' + (ctx.usage_pct >= 80 ? 'danger' : ctx.usage_pct >= 60 ? 'warn' : 'info');
        } else {
          elValCtx.textContent = '—';
          elMCtx.className = 'metric clickable';
        }

        elValFail.textContent = String(stats.failure_count);
        elMFail.className = 'metric clickable' + (stats.failure_count > 0 ? ' danger' : ' ok');

        const cmdCnt = data.commands?.total || 0;
        const fileCnt = data.files?.unique_files || 0;
        const turnsCnt = (data.user_turns || []).length;
        if ($('tabTurnsCnt')) $('tabTurnsCnt').textContent = turnsCnt > 0 ? `(${turnsCnt})` : '';
        const fleetCnt = (data.fleet?.children?.length || 0) + (data.fleet?.events?.length || 0);
        $('tabFleetCnt').textContent = fleetCnt > 0 ? `(${fleetCnt})` : '';

        const cidShort = (data.session?.conversation_id || '').slice(0, 8);
        const stateTag = isRunning ? tr('运行中', 'Running') : tr('已结束', 'Idle');
        elFooterLeft.textContent = `${stateTag} · ${cidShort} · ${tr('共', '')} ${(data.steps || []).length}/${stats.total_steps} ${tr('步', 'steps')}`;

        const steps = data.steps || [];
        const latest = steps.length ? steps[steps.length - 1] : null;
        const diagItems = data.diagnostics?.items || [];
        if (data.warning) {
          elAlertBar.className = 'alert-bar show warn-tone';
          elAlertBar.textContent = `⚠ ${data.warning}`;
        } else if (diagItems.length) {
          const topD = diagItems[0];
          const diagKind = String(topD.kind || topD.code || '');
          const diagHay = `${diagKind} ${topD.title || ''}`;
          const isDropDiag = diagKind === 'cache_drop' || diagHay.includes('缓存');
          const isCtxDiag = diagKind === 'context_high' || diagHay.includes('上下文') || diagHay.includes('压缩');
          const jumpLabel = isDropDiag ? tr('查看归因 ↗', 'Inspect Drops ↗') : (isCtxDiag ? tr('查看上下文 ↗', 'Open Context ↗') : tr('查看失败 ↗', 'View Errors ↗'));
          elAlertBar.className = (topD.level === 'critical' ? 'alert-bar show clickable-bar' : 'alert-bar show warn-tone clickable-bar');
          elAlertBar.innerHTML = `<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;width:100%"><span style="flex:1;min-width:0"><strong>⚠ ${esc(topD.title)}</strong>${topD.suggestion ? ` · ${esc(topD.suggestion)}` : ''}</span><button class="chip" id="btnDiagJump" style="padding:1px 7px">${jumpLabel}</button>${topD.copy_cmd ? `<button class="chip" id="btnDiagCopy" style="padding:1px 7px">${tr('复制', 'Copy')} ${esc(topD.copy_cmd)}</button>` : ''}</div>`;
          const doDiagJump = () => {
            if (isDropDiag) {
              switchTab('context');
              setTimeout(() => $('ctxCacheDropCard')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
            } else if (isCtxDiag) {
              switchTab('context');
            } else {
              switchTab('live');
              state.filterCat = 'error';
              document.querySelectorAll('#view-live .chip').forEach((c) => c.classList.toggle('active', c.dataset.cat === 'error'));
              if (state.lastData) renderLive(state.lastData, true);
            }
          };
          elAlertBar.onclick = (ev) => {
            if (ev.target.closest('#btnDiagCopy')) return;
            doDiagJump();
          };
          const bdc = $('btnDiagCopy');
          if (bdc) bdc.addEventListener('click', (ev) => {
            ev.stopPropagation();
            copyWithFeedback(topD.copy_cmd, bdc, `${tr('已复制', 'Copied')} ${topD.copy_cmd}`);
          });
        } else if (isRunning && latest && latest.step_type === 17) {
          elAlertBar.onclick = () => jumpToLiveStep(latest.idx);
          elAlertBar.className = 'alert-bar show clickable-bar';
          elAlertBar.textContent = `✕ ${tr(`最新步骤 #${latest.idx} 发生重试/失败：`, `Latest step #${latest.idx} failed: `)}${latest.summary}`;
        } else if (isRunning && stats.silence_seconds >= 90 && stats.last_error) {
          elAlertBar.onclick = () => jumpToLiveStep(stats.last_error.idx);
          elAlertBar.className = 'alert-bar show clickable-bar';
          elAlertBar.textContent = `⚠ ${tr(`已静默 ${fmtDuration(stats.silence_seconds)} · 最近一次失败 (#${stats.last_error.idx})：`, `Stalled ${fmtDuration(stats.silence_seconds)} · Last error (#${stats.last_error.idx}): `)}${stats.last_error.summary}`;
        } else {
          elAlertBar.onclick = null;
          elAlertBar.className = 'alert-bar';
        }
        state.pollIntervalMs = (isRunning || data.has_running) ? 2000 : 12000;
      } else {
        state.silenceBaseSec = null;
        elPulse.className = 'pulse-dot';
        elValStep.textContent = '—';
        elLblSilence.textContent = '静默时长';
        elValSilence.textContent = '—';
        elMSilence.className = 'metric';
        elValCtx.textContent = '—';
        elMCtx.className = 'metric clickable';
        elValFail.textContent = '0';
        elMFail.className = 'metric clickable';
        if ($('tabTurnsCnt')) $('tabTurnsCnt').textContent = '';
        elFooterLeft.textContent = '纯本地只读 · 暂无会话';
        if (data.warning) {
          elAlertBar.className = 'alert-bar show warn-tone';
          elAlertBar.textContent = `⚠ ${data.warning}`;
        } else {
          elAlertBar.className = 'alert-bar';
        }
      }

      const pollLbl = state.paused ? tr('已暂停', 'Paused') : (state.pollIntervalMs >= 10000 ? tr('静默 12s', 'Idle 12s') : '2s');
      elFooterRight.textContent = `${pollLbl}${data.cache_hit ? tr(' · ⚡缓存', ' · ⚡cached') : ''} · ${fmtTime(Date.now() / 1000)}`;

      evaluateProactiveAlerts(data);

      if (state.tab === 'live') renderLive(data);
      else if (state.tab === 'context') renderContext(data);
      else if (state.tab === 'turns') renderTurns(data);
      else if (state.tab === 'activity') renderActivity(data);
      else if (state.tab === 'fleet') renderFleet(data);
    }

    async function fetchActivity() {
      if (state.inFlight) return;
      state.inFlight = true;
      try {
        const params = new URLSearchParams({
          limit: '0',
          view: state.viewMode,
          ctx_limit: String(state.ctxLimit),
        });
        if (state.selectedSession) {
          params.set('session', state.selectedSession);
          if (state.hostConversationId && state.selectedSession === state.hostConversationId) {
            params.set('host', '1');
          }
        }
        const res = await fetch(`/api/activity?${params.toString()}`, { cache: 'no-store' });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        render(data);
      } catch (err) {
        elAlertBar.className = 'alert-bar show warn-tone';
        elAlertBar.textContent = `⚠ 拉取数据失败：${err.message}`;
      } finally {
        state.inFlight = false;
      }
    }

    // ---------- EVENT BINDINGS ----------
    document.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    elFeed.addEventListener('click', (e) => {
      const card = e.target.closest('.step');
      if (!card) return;
      const idx = Number(card.dataset.idx);
      state.selectedLiveIdx = idx;
      if (document.documentElement.classList.contains('layout-wide')) {
        renderLiveInspector(state.liveOrdered);
        return;
      }
      if (state.expandedIdx.has(idx)) { state.expandedIdx.delete(idx); card.classList.remove('expanded'); }
      else { state.expandedIdx.add(idx); card.classList.add('expanded'); }
    });

    elFeed.addEventListener('scroll', () => {
      const atTop = elFeed.scrollTop <= 24;
      if (atTop) { state.unseenCount = 0; elJumpBtn.classList.remove('show'); }
      else if (state.lastData?.active) {
        elJumpBtn.textContent = state.unseenCount > 0 ? `↑ ${state.unseenCount} 条新步骤` : '↑ 回到顶部';
        elJumpBtn.classList.add('show');
      }
    });

    elJumpBtn.addEventListener('click', () => {
      elFeed.scrollTop = 0;
      state.unseenCount = 0; state.autoFollow = true;
      elFollowBtn.classList.add('active'); elJumpBtn.classList.remove('show');
    });

    elHostBtn.addEventListener('click', () => {
      if (state.hostConversationId) selectSession(state.hostConversationId, true);
    });

    elLiveBtn.addEventListener('click', () => selectSession('', false));

    elFollowBtn.addEventListener('click', () => {
      state.autoFollow = !state.autoFollow;
      elFollowBtn.classList.toggle('active', state.autoFollow);
      if (state.autoFollow && state.tab === 'live') {
        elFeed.scrollTop = 0;
        state.unseenCount = 0; elJumpBtn.classList.remove('show');
      }
    });

    elPauseBtn.addEventListener('click', () => {
      state.paused = !state.paused;
      elPauseBtn.textContent = state.paused ? tr('继续', 'Resume') : tr('暂停', 'Pause');
      elPauseBtn.classList.toggle('active', state.paused);
      if (!state.paused) fetchActivity();
    });

    document.querySelectorAll('#view-live .chip').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.filterCat = btn.dataset.cat;
        document.querySelectorAll('#view-live .chip').forEach((c) => c.classList.toggle('active', c === btn));
        if (state.lastData) renderLive(state.lastData);
      });
    });

    elMCtx.addEventListener('click', () => switchTab('context'));
    elMFail.addEventListener('click', () => {
      switchTab('live');
      const next = state.filterCat === 'error' ? 'all' : 'error';
      state.filterCat = next;
      document.querySelectorAll('#view-live .chip').forEach((c) => c.classList.toggle('active', c.dataset.cat === next));
      if (state.lastData) renderLive(state.lastData);
    });

    elSearch.addEventListener('input', () => {
      state.searchQuery = elSearch.value;
      if (state.lastData) renderLive(state.lastData);
    });

    // Context controls
    $('btnViewWindow').addEventListener('click', () => {
      state.viewMode = 'window';
      $('btnViewWindow').classList.add('active'); $('btnViewFull').classList.remove('active');
      fetchActivity();
    });
    $('btnViewFull').addEventListener('click', () => {
      state.viewMode = 'full';
      $('btnViewFull').classList.add('active'); $('btnViewWindow').classList.remove('active');
      fetchActivity();
    });
    document.querySelectorAll('#view-context [data-ctx-limit]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.ctxLimit = Number(btn.dataset.ctxLimit);
        document.querySelectorAll('#view-context [data-ctx-limit]').forEach((c) => c.classList.toggle('active', c === btn));
        fetchActivity();
      });
    });
    $('btnCopyCompact').addEventListener('click', () => {
      const cmd = state.lastData?.health?.smart_compact_cmd || '/compact';
      copyWithFeedback(
        cmd,
        $('btnCopyCompact'),
        state.lastData?.health?.smart_compact_cmd ? tr('已复制定制 /compact 压缩指令', 'Copied tailored /compact') : tr('已复制 /compact', 'Copied /compact'),
      );
    });

    // Turns 3-level stats controls
    document.querySelectorAll('#view-turns [data-tord]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.turnsOrder = btn.dataset.tord;
        document.querySelectorAll('#view-turns [data-tord]').forEach((c) => c.classList.toggle('active', c === btn));
        if (state.lastData) renderTurns(state.lastData, true);
      });
    });
    $('btnExpandAllTurns').addEventListener('click', () => {
      const uts = state.lastData?.user_turns || [];
      if (state.openTurns.size > 0) {
        state.openTurns.clear();
        state.openSubsteps.clear();
        $('btnExpandAllTurns').textContent = '展开全部';
      } else {
        uts.forEach((u) => state.openTurns.add(u.turn_num));
        $('btnExpandAllTurns').textContent = '收起全部';
      }
      if (state.lastData) renderTurns(state.lastData, true);
    });
    elTurnsSearch.addEventListener('input', () => {
      state.turnsQuery = elTurnsSearch.value;
      if (state.lastData) renderTurns(state.lastData, true);
    });

    // Activity sub-tabs
    $('subCmdBtn').addEventListener('click', () => {
      state.actSub = 'commands';
      $('subCmdBtn').classList.add('active'); $('subFileBtn').classList.remove('active');
      if (state.lastData) renderActivity(state.lastData);
    });
    $('subFileBtn').addEventListener('click', () => {
      state.actSub = 'files';
      $('subFileBtn').classList.add('active'); $('subCmdBtn').classList.remove('active');
      if (state.lastData) renderActivity(state.lastData);
    });
    elActSearch.addEventListener('input', () => {
      state.actQuery = elActSearch.value;
      if (state.lastData) renderActivity(state.lastData);
    });

    // Fleet filters
    document.querySelectorAll('#view-fleet [data-fkind]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.fleetKind = btn.dataset.fkind;
        document.querySelectorAll('#view-fleet [data-fkind]').forEach((c) => c.classList.toggle('active', c === btn));
        if (state.lastData) renderFleet(state.lastData, true);
      });
    });
    elFleetSearch.addEventListener('input', () => {
      state.fleetQuery = elFleetSearch.value;
      if (state.lastData) renderFleet(state.lastData, true);
    });

    // Currency toggle ($ / ¥)
    const elCcyBtn = $('ccyBtn');
    if (elCcyBtn) {
      elCcyBtn.textContent = state.currency === 'CNY' ? '¥' : '$';
      elCcyBtn.addEventListener('click', () => {
        state.currency = state.currency === 'CNY' ? 'USD' : 'CNY';
        localStorage.setItem('agy_ctx_ccy', state.currency);
        elCcyBtn.textContent = state.currency === 'CNY' ? '¥' : '$';
        if (state.lastData) {
          state.lastCtxSig = '';
          state.lastFleetSig = '';
          render(state.lastData);
        }
        showToast(state.currency === 'CNY' ? '费用显示已切换为人民币 (¥)' : '费用显示已切换为美元 ($)');
      });
    }

    // ===== Responsive Dual-Mode Transition Controller (Zero-Flash GPU FLIP + Smooth Split Drawers) =====
    (function initResponsiveTransitions() {
      const root = document.documentElement;
      const appEl = document.querySelector('.app');
      const headerEl = document.querySelector('.header');
      const mainEl = document.querySelector('.main');
      const TRANS_MS = 360;
      const TRANS_EASE = 'cubic-bezier(0.25, 0.75, 0.5, 1)';

      let curWide = root.classList.contains('layout-wide');
      let lastWidth = 0;
      let lastWidthAt = 0;
      let shrinkStartW = 0;
      let shrinkStartAt = 0;
      let predictedNarrow = false;
      let lastWorkspaceW = 0;
      let observedSplitEl = null;
      let splitRo = null;
      let resizeEndTimer = null;
      let flipCleanTimer = null;
      let reparentTimer = null;
      let resizeRaf = 0;
      let activeFlipEls = [];

      function moveDrawerCards(toWide) {
        const ctxRight = $('ctxRightInner');
        const ctxSlot = $('ctxNarrowSlot');
        const ctxTarget = toWide ? ctxRight : ctxSlot;
        if (ctxTarget) {
          const bCard = $('ctxBrowserCard');
          const hCard = $('ctxHeavyCard');
          if (bCard && bCard.parentElement !== ctxTarget) ctxTarget.appendChild(bCard);
          if (hCard && hCard.parentElement !== ctxTarget) ctxTarget.appendChild(hCard);
        }
        const flRight = $('fleetRightInner');
        const flSlot = $('fleetNarrowSlot');
        const flTarget = toWide ? flRight : flSlot;
        if (flTarget) {
          const iCard = $('fleetInspectorCard');
          if (iCard && iCard.parentElement !== flTarget) flTarget.appendChild(iCard);
        }
      }

      function reducedMotion() {
        return Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
      }

      function clearFlipStyles(els) {
        for (const el of els) {
          el.classList.remove('flip-anim');
          el.style.transition = '';
          el.style.transform = '';
          el.style.opacity = '';
          el.style.willChange = '';
        }
      }

      function pulseCls(el, cls, ms = 340) {
        if (!el || reducedMotion()) return;
        el.classList.remove('pane-fade-up', 'pane-right-in');
        void el.offsetWidth;
        el.classList.add(cls);
        clearTimeout(el._paneAnimTimer);
        el._paneAnimTimer = setTimeout(() => el.classList.remove(cls), ms);
      }

      function captureLiveAnchor() {
        if (state.tab !== 'live' || !elFeed) return null;
        const feedRect = elFeed.getBoundingClientRect();
        const rows = elFeed.querySelectorAll('.step[data-idx]');
        for (const row of rows) {
          const r = row.getBoundingClientRect();
          if (r.bottom > feedRect.top + 4) {
            return { idx: row.dataset.idx, offset: r.top - feedRect.top };
          }
        }
        return null;
      }

      function restoreLiveAnchor(anchor) {
        if (state.tab !== 'live' || !elFeed || !anchor?.idx) return;
        const target = elFeed.querySelector(`.step[data-idx="${anchor.idx}"]`);
        if (!target) return;
        const feedRect = elFeed.getBoundingClientRect();
        const r = target.getBoundingClientRect();
        elFeed.scrollTop += (r.top - feedRect.top) - anchor.offset;
      }

      function captureTurnsAnchor() {
        if (state.tab !== 'turns' || !elTurnsBody) return null;
        const pane = elTurnsBody.querySelector('.turns-list-pane');
        if (!pane || pane.scrollTop <= 4) return null;
        const paneRect = pane.getBoundingClientRect();
        const cards = pane.querySelectorAll('.tcard[data-turn-card]');
        for (const card of cards) {
          const r = card.getBoundingClientRect();
          if (r.bottom > paneRect.top + 4) {
            return { turnNum: card.dataset.turnCard, offset: r.top - paneRect.top };
          }
        }
        return null;
      }

      function restoreTurnsAnchor(anchor) {
        if (state.tab !== 'turns' || !elTurnsBody || !anchor?.turnNum) return;
        const pane = elTurnsBody.querySelector('.turns-list-pane');
        if (!pane) return;
        const target = pane.querySelector(`.tcard[data-turn-card="${anchor.turnNum}"]`);
        if (!target) return;
        const paneRect = pane.getBoundingClientRect();
        const r = target.getBoundingClientRect();
        pane.scrollTop += (r.top - paneRect.top) - anchor.offset;
      }

      function applyWide(nextWide, animate) {
        if (nextWide === curWide) return;
        const doAnim = animate && !reducedMotion();
        const turnsAnchor = captureTurnsAnchor();
        const liveAnchor = captureLiveAnchor();

        clearTimeout(reparentTimer);

        // When opening wide drawer, move Context/Fleet right-pane cards into right drawer immediately so they glide in smoothly
        if (nextWide || !doAnim) {
          moveDrawerCards(nextWide);
        }

        let headerH0 = 0;
        const hdrTargets = [];
        const firstRects = new Map();

        if (doAnim) {
          headerH0 = headerEl ? headerEl.getBoundingClientRect().height : 0;
          document.querySelectorAll('.header .metric, .header .tab-btn').forEach((el) => {
            if (el.offsetParent !== null) {
              hdrTargets.push(el);
              firstRects.set(el, el.getBoundingClientRect());
            }
          });
          clearTimeout(flipCleanTimer);
          clearFlipStyles(activeFlipEls);
          activeFlipEls = [];
        }

        curWide = nextWide;
        root.classList.toggle('layout-wide', nextWide);

        // When closing wide drawer, wait until the grid collapse transition completely finishes
        // before moving cards back into the below-the-fold narrow slot so zero mid-animation reflow occurs
        if (!nextWide && doAnim) {
          reparentTimer = setTimeout(() => {
            if (!curWide) {
              requestAnimationFrame(() => {
                if (!curWide) moveDrawerCards(false);
              });
            }
          }, TRANS_MS + 24);
        }

        if (nextWide) {
          if (state.tab === 'live' && state.liveOrdered.length) renderLiveInspector(state.liveOrdered);
          if (state.tab === 'turns' && state.turnsListCache.length) renderTurnsInspector(state.turnsListCache);
          if (state.tab === 'activity' && state.actSub === 'commands' && state.cmdListCache.length) {
            renderCmdInspector(state.cmdListCache);
          }
          if (state.tab === 'activity' && state.actSub === 'files' && state.fileListCache.length) {
            renderFileInspector(state.fileListCache);
          }
        }
        restoreLiveAnchor(liveAnchor);
        restoreTurnsAnchor(turnsAnchor);

        if (!doAnim) return;

        // Pure GPU vertical compensation on .main + Header FLIP (matching Commands' exact smoothness!)
        const headerH1 = headerEl ? headerEl.getBoundingClientRect().height : headerH0;
        const dh = Math.max(-120, Math.min(120, headerH0 - headerH1));
        const moved = [];

        if (mainEl && Math.abs(dh) >= 1) {
          mainEl.classList.add('flip-anim');
          mainEl.style.transition = 'none';
          mainEl.style.transform = `translate3d(0px, ${dh.toFixed(1)}px, 0)`;
          moved.push(mainEl);
        }

        for (const el of hdrTargets) {
          const first = firstRects.get(el);
          if (!first || el.offsetParent === null) continue;
          const last = el.getBoundingClientRect();
          let dx = first.left - last.left;
          let dy = first.top - last.top;
          if (Math.abs(dx) < 1 && Math.abs(dy) < 1) continue;
          dx = Math.max(-420, Math.min(420, dx));
          dy = Math.max(-96, Math.min(96, dy));
          el.classList.add('flip-anim');
          el.style.transition = 'none';
          el.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;
          el.style.opacity = '0.82';
          moved.push(el);
        }

        state.layoutTransitionUntil = Date.now() + TRANS_MS + 90;
        if (!moved.length) return;

        void root.offsetWidth;
        for (const el of moved) {
          el.style.transition = `transform ${TRANS_MS}ms ${TRANS_EASE}, opacity 260ms ease-out`;
          el.style.transform = 'translate3d(0px, 0px, 0)';
          if (el !== mainEl) el.style.opacity = '1';
        }

        activeFlipEls = moved;
        flipCleanTimer = setTimeout(() => {
          clearFlipStyles(activeFlipEls);
          activeFlipEls = [];
        }, TRANS_MS + 30);
      }

      function handleWidth(width, animate) {
        const w = Math.round(width || (appEl ? appEl.clientWidth : 0) || root.clientWidth || window.innerWidth || 0);
        if (w <= 0) return;

        const res = window.__agyResolveWideState
          ? window.__agyResolveWideState(w)
          : { wide: w >= 960, ratio: 1, workspaceW: w, source: 'fallback', splitEl: null };

        if (animate && w === lastWidth && res.workspaceW === lastWorkspaceW) return;

        const now = performance.now();
        const prevW = lastWidth;
        const dt = lastWidthAt ? Math.max(4, now - lastWidthAt) : 16;
        const vel = prevW > 0 ? (w - prevW) / dt : 0; // px/ms

        if (prevW > 0 && w < prevW) {
          if (!shrinkStartAt || now - lastWidthAt > 180) {
            shrinkStartW = prevW;
            shrinkStartAt = now;
          }
        } else if (w > prevW) {
          shrinkStartW = 0;
          shrinkStartAt = 0;
          predictedNarrow = false;
        }

        lastWidth = w;
        lastWidthAt = now;
        lastWorkspaceW = res.workspaceW;
        root.dataset.layoutRatio = String(Math.round(res.ratio * 100));
        root.dataset.layoutSource = res.source;

        if (res.splitEl && res.splitEl !== observedSplitEl && typeof ResizeObserver === 'function') {
          try {
            if (splitRo) splitRo.disconnect();
            observedSplitEl = res.splitEl;
            splitRo = new ResizeObserver(() => {
              handleWidth((appEl ? appEl.clientWidth : 0) || root.clientWidth || window.innerWidth, true);
            });
            splitRo.observe(observedSplitEl);
          } catch (_) {}
        }

        // During a fast host Restore shrink (e.g. Maximize -> Restore to just under 50%),
        // Antigravity's ease-out tail takes ~100ms to creep the final 20px across the 50% line.
        // Pre-triggering Wide -> Narrow once (latched via predictedNarrow until growth or settle)
        // keeps the transition strictly monotonic with zero frame-to-frame oscillation.
        let nextWide = res.wide;
        if (!res.wide) {
          predictedNarrow = false;
        } else if (predictedNarrow) {
          nextWide = false;
        } else if (animate && curWide && res.workspaceW > 0 && shrinkStartAt) {
          const totalDrop = shrinkStartW - w;
          const halfW = res.workspaceW * 0.5;
          if (totalDrop >= 120 && res.ratio <= 0.56 && vel < -0.1 && (w + vel * 65) <= halfW) {
            predictedNarrow = true;
            nextWide = false;
          }
        }

        if (animate) {
          root.classList.add('is-resizing');
          clearTimeout(resizeEndTimer);
          resizeEndTimer = setTimeout(() => {
            root.classList.remove('is-resizing');
            shrinkStartW = 0;
            shrinkStartAt = 0;
            predictedNarrow = false;
            // Reconcile strictly to exact >50% steady-state once resize settles
            const curW = Math.round((appEl ? appEl.clientWidth : 0) || root.clientWidth || window.innerWidth || 0);
            if (curW > 0 && window.__agyResolveWideState) {
              const settled = window.__agyResolveWideState(curW);
              applyWide(settled.wide, true);
            }
            syncTabInk(true);
          }, 140);
        }

        applyWide(nextWide, animate);
        requestAnimationFrame(() => syncTabInk(true));
      }

      // Sync once without animation on startup
      handleWidth((appEl ? appEl.clientWidth : 0) || root.clientWidth || window.innerWidth, false);

      if (typeof ResizeObserver === 'function') {
        const ro = new ResizeObserver((entries) => {
          const entry = entries[entries.length - 1];
          const w = entry?.contentRect?.width || (appEl ? appEl.clientWidth : 0) || root.clientWidth || window.innerWidth;
          handleWidth(w, true);
        });
        ro.observe(appEl || root);
      }
      window.addEventListener('resize', () => {
        if (resizeRaf) return;
        resizeRaf = requestAnimationFrame(() => {
          resizeRaf = 0;
          handleWidth((appEl ? appEl.clientWidth : 0) || window.innerWidth, true);
        });
      }, { passive: true });
    })();

    applyStaticI18n();
    initExportController();
    initAlertController();
    initCommandPalette();
    initThemeAndShortcuts();

    // Header ⌘K quick trigger & Jump-Back pill
    $('cmdkBtn')?.addEventListener('click', () => {
      if (typeof window.__agyOpenPalette === 'function') window.__agyOpenPalette();
    });
    elBackPill?.addEventListener('click', () => popJumpBack());

    // Sliding GPU Tab Ink Bar sync
    requestAnimationFrame(() => syncTabInk(true));
    if (elMainTabs && typeof ResizeObserver === 'function') {
      try {
        const tabInkRo = new ResizeObserver(() => syncTabInk(true));
        tabInkRo.observe(elMainTabs);
      } catch (_) {}
    }

    // Wide-Mode Draggable Split-Pane Resizers (per-tab persisted + double-click reset)
    (function initSplitResizers() {
      const SPLIT_KEY = 'agy_ctx_splits';
      const DEFAULTS = {
        live: 42,
        context: 54,
        turns: 52,
        fleet: 48,
        activity: 44,
      };
      const SELECTORS = [
        ['live', '.live-workbench'],
        ['context', '.ctx-cockpit'],
        ['turns', '.turns-split'],
        ['fleet', '.fleet-split'],
        ['activity', '.act-split'],
      ];
      let saved = {};
      try { saved = JSON.parse(localStorage.getItem(SPLIT_KEY) || '{}') || {}; } catch (_) { saved = {}; }

      function getPct(key) {
        const v = Number(saved[key]);
        return Number.isFinite(v) && v >= 28 && v <= 72 ? v : DEFAULTS[key];
      }
      function applySplitPct(key, pct, persist = false) {
        const clamped = Math.round(Math.max(28, Math.min(72, pct)) * 10) / 10;
        const leftFr = (clamped / 100).toFixed(3);
        const rightFr = ((100 - clamped) / 100).toFixed(3);
        document.documentElement.style.setProperty(`--split-${key}`, `${leftFr}fr ${rightFr}fr`);
        document.querySelectorAll(`.split-resizer[data-split-key="${key}"]`).forEach((h) => {
          h.style.setProperty('--resizer-x', `${clamped}%`);
        });
        if (persist) {
          saved[key] = clamped;
          try { localStorage.setItem(SPLIT_KEY, JSON.stringify(saved)); } catch (_) {}
        }
      }
      function resetSplitPct(key) {
        delete saved[key];
        try { localStorage.setItem(SPLIT_KEY, JSON.stringify(saved)); } catch (_) {}
        applySplitPct(key, DEFAULTS[key], false);
        showToast(tr('已恢复默认分栏比例', 'Reset split ratio'));
      }

      Object.keys(DEFAULTS).forEach((k) => applySplitPct(k, getPct(k), false));

      function mountAll() {
        for (const [key, sel] of SELECTORS) {
          document.querySelectorAll(sel).forEach((container) => {
            if (container.querySelector(`:scope > .split-resizer[data-split-key="${key}"]`)) return;
            const handle = document.createElement('div');
            handle.className = 'split-resizer';
            handle.dataset.splitKey = key;
            handle.title = tr('拖动调整左右分栏比例 · 双击重置', 'Drag to resize split · Double-click to reset');
            handle.style.setProperty('--resizer-x', `${getPct(key)}%`);
            handle.addEventListener('dblclick', (e) => {
              e.stopPropagation();
              resetSplitPct(key);
            });
            handle.addEventListener('pointerdown', (e) => {
              if (e.button !== 0 || !document.documentElement.classList.contains('layout-wide')) return;
              e.preventDefault();
              handle.setPointerCapture(e.pointerId);
              handle.classList.add('dragging');
              document.documentElement.classList.add('is-col-resizing');
              const rect = container.getBoundingClientRect();
              let curPct = getPct(key);
              const onMove = (ev) => {
                if (!rect.width) return;
                curPct = ((ev.clientX - rect.left) / rect.width) * 100;
                applySplitPct(key, curPct, false);
              };
              const onUp = () => {
                handle.classList.remove('dragging');
                document.documentElement.classList.remove('is-col-resizing');
                handle.removeEventListener('pointermove', onMove);
                handle.removeEventListener('pointerup', onUp);
                handle.removeEventListener('pointercancel', onUp);
                applySplitPct(key, curPct, true);
              };
              handle.addEventListener('pointermove', onMove);
              handle.addEventListener('pointerup', onUp);
              handle.addEventListener('pointercancel', onUp);
            });
            container.appendChild(handle);
          });
        }
      }

      mountAll();
      const mainEl = document.querySelector('.main');
      if (mainEl && typeof MutationObserver === 'function') {
        const mo = new MutationObserver(() => mountAll());
        mo.observe(mainEl, { childList: true, subtree: true });
      }
    })();

    // Adaptive polling (2s when active, 12s idle backoff for finished sessions) + 1s silence ticker
    async function pollLoop() {
      if (!state.paused) await fetchActivity();
      setTimeout(pollLoop, state.pollIntervalMs || 2000);
    }
    pollLoop();
    setInterval(() => { if (!state.paused) updateSilenceDisplay(); }, 1000);

    // ===== Online Update Controller (Manual by default, opt-in 12h auto-check) =====
    (function initUpdater() {
      const AUTO_KEY = 'agy_ctx_auto_check';
      const LAST_CHECK_KEY = 'agy_ctx_last_check_ts';
      const AUTO_INTERVAL_MS = 12 * 3600 * 1000;

      const btn = $('updateBtn');
      const modalHtml = `
        <div id="updBackdrop" class="upd-backdrop" role="dialog" aria-modal="true">
          <div class="upd-modal">
            <div class="upd-hdr">
              <div class="upd-title">AGY Context 在线更新</div>
              <button id="updClose" class="upd-close" title="关闭">×</button>
            </div>
            <div class="upd-ver-grid">
              <div class="upd-ver-box"><span class="k">当前版本</span><span class="v" id="updCurVer">v1.0.0</span></div>
              <div class="upd-ver-box"><span class="k">远程最新版本</span><span class="v" id="updLatVer">未检查</span></div>
            </div>
            <div id="updStatus" class="upd-status">默认仅在手动点击时连接 GitHub Releases，下载前强制校验 SHA-256 并在失败时自动回滚。</div>
            <div id="updNotes" class="upd-notes"></div>
            <div class="upd-opt">
              <label><input type="checkbox" id="updAutoChk" /> 打开面板时自动检查更新（每 12 小时）</label>
            </div>
            <div class="upd-actions">
              <a id="updReleasesLink" class="upd-link" href="https://github.com/moxi9997/agy-context/releases" target="_blank" rel="noreferrer">Releases ↗</a>
              <button id="updBtnCheck" class="upd-act-btn">检查更新</button>
              <button id="updBtnApply" class="upd-act-btn primary" disabled>一键更新</button>
            </div>
          </div>
        </div>`;
      document.body.insertAdjacentHTML('beforeend', modalHtml);

      const backdrop = $('updBackdrop');
      const elCur = $('updCurVer');
      const elLat = $('updLatVer');
      const elStatus = $('updStatus');
      const elNotes = $('updNotes');
      const elAuto = $('updAutoChk');
      const elCheck = $('updBtnCheck');
      const elApply = $('updBtnApply');
      const elLink = $('updReleasesLink');

      let updState = { current: '1.0.0', latest: null, hasUpdate: false, canApply: false, busy: false };

      elAuto.checked = localStorage.getItem(AUTO_KEY) === '1';
      elAuto.addEventListener('change', () => {
        localStorage.setItem(AUTO_KEY, elAuto.checked ? '1' : '0');
        showToast(elAuto.checked ? '已开启 12 小时自动检查更新' : '已关闭自动检查更新（仅手动）');
      });

      function setStatus(text, cls = '') {
        elStatus.textContent = text;
        elStatus.className = 'upd-status' + (cls ? ' ' + cls : '');
      }

      function syncBtn() {
        btn.textContent = updState.hasUpdate ? `v${updState.current} ↑` : `v${updState.current}`;
        btn.classList.toggle('has-update', updState.hasUpdate);
        btn.title = updState.hasUpdate ? `发现新版本 v${updState.latest}，点击更新` : `当前版本 v${updState.current}，点击检查更新`;
        elCur.textContent = `v${updState.current}`;
        elApply.disabled = updState.busy || !(updState.hasUpdate && updState.canApply);
        elCheck.disabled = updState.busy;
      }

      async function loadLocalVersion() {
        try {
          const r = await fetch('/api/version', { cache: 'no-store' });
          const d = await r.json();
          if (d?.version) updState.current = d.version;
          if (d?.releases_url) elLink.href = d.releases_url;
        } catch {}
        syncBtn();
      }

      async function doCheck(silent = false) {
        if (updState.busy) return;
        updState.busy = true;
        syncBtn();
        if (!silent) setStatus('正在连接 GitHub Releases 检查最新版本…');
        try {
          const r = await fetch('/api/update/check', { cache: 'no-store' });
          const d = await r.json();
          localStorage.setItem(LAST_CHECK_KEY, String(Date.now()));
          if (d?.current_version) updState.current = d.current_version;
          if (d?.releases_url) elLink.href = d.releases_url;
          if (!d?.ok) {
            elLat.textContent = '检查失败';
            updState.hasUpdate = false;
            updState.canApply = false;
            if (!silent) setStatus(d?.error || '检查更新失败，请确认网络可访问 GitHub', 'err');
          } else {
            updState.latest = d.latest_version;
            updState.hasUpdate = Boolean(d.has_update);
            updState.canApply = Boolean(d.can_auto_apply);
            elLat.textContent = d.latest_version ? `v${d.latest_version}` : '暂无发布';
            if (d.notes && d.notes.trim()) {
              elNotes.textContent = d.notes.trim();
              elNotes.classList.add('show');
            } else {
              elNotes.classList.remove('show');
            }
            if (d.has_update) {
              setStatus(`发现新版本 v${d.latest_version}（当前 v${d.current_version}），点击「一键更新」自动校验并覆盖安装。`, 'ok');
              if (silent) showToast(`AGY Context 发现新版本 v${d.latest_version}`);
            } else {
              setStatus(`当前已是最新版本 v${d.current_version}。`, 'ok');
            }
          }
        } catch (err) {
          elLat.textContent = '检查失败';
          if (!silent) setStatus(`请求失败: ${err?.message || err}`, 'err');
        } finally {
          updState.busy = false;
          syncBtn();
        }
      }

      async function waitForRestartAndReload(targetVer) {
        for (let i = 0; i < 25; i++) {
          await new Promise((r) => setTimeout(r, 600));
          try {
            const res = await fetch('/api/version', { cache: 'no-store' });
            if (res.ok) {
              const d = await res.json();
              if (d?.ok) {
                setStatus(`已成功更新至 v${d.version || targetVer}，正在刷新界面…`, 'ok');
                setTimeout(() => location.reload(), 300);
                return;
              }
            }
          } catch {}
        }
        setStatus(`文件已更新至 v${targetVer}，请在插件页关闭再重新开启 AGY Context 完成重载。`, 'ok');
      }

      async function doApply() {
        if (updState.busy) return;
        updState.busy = true;
        syncBtn();
        setStatus('正在下载更新包并校验 SHA-256 完整性…');
        try {
          const safeFetch = window.sidecar?.fetch ? window.sidecar.fetch : fetch;
          const r = await safeFetch('/api/update/apply', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({}),
          });
          const d = await r.json();
          if (!d?.ok) {
            setStatus(d?.error || '更新失败', 'err');
          } else if (!d.updated) {
            setStatus(d.message || '当前已是最新版本', 'ok');
          } else {
            updState.current = d.to_version;
            updState.hasUpdate = false;
            const mcpHint = d.mcp_reload_needed ? '（若使用左侧全局仪表板，可开关插件一次重载 MCP）' : '';
            if (d.sidecar_restart_needed) {
              setStatus(`已更新至 v${d.to_version}（共 ${d.files_count} 个文件校验通过），侧栏正在自动热重启…${mcpHint}`, 'ok');
              await waitForRestartAndReload(d.to_version);
            } else {
              setStatus(`已更新至 v${d.to_version}（共 ${d.files_count} 个文件校验通过），正在刷新界面…${mcpHint}`, 'ok');
              setTimeout(() => location.reload(), 500);
            }
          }
        } catch (err) {
          setStatus(`更新异常: ${err?.message || err}`, 'err');
        } finally {
          updState.busy = false;
          syncBtn();
        }
      }

      btn.addEventListener('click', () => {
        backdrop.classList.add('open');
        if (!updState.latest) doCheck(false);
      });
      $('updClose').addEventListener('click', () => backdrop.classList.remove('open'));
      backdrop.addEventListener('click', (e) => { if (e.target === backdrop) backdrop.classList.remove('open'); });
      elCheck.addEventListener('click', () => doCheck(false));
      elApply.addEventListener('click', () => doApply());

      loadLocalVersion().then(() => {
        if (localStorage.getItem(AUTO_KEY) === '1') {
          const last = Number(localStorage.getItem(LAST_CHECK_KEY) || 0);
          if (!last || Date.now() - last > AUTO_INTERVAL_MS) doCheck(true);
        }
      });
    })();
