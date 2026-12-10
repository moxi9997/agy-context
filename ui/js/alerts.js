    // ---------- PROACTIVE ANOMALY ALERT ENGINE (Stall / Compaction / Cache Drop / Retries) ----------
    const ALERT_RULES_KEY = 'agy_ctx_alert_rules';
    const DEFAULT_ALERT_RULES = {
      enabled: true,
      silenceSec: 90,
      ctxPct: 80,
      cacheDropBelow: 50,
      retryCount: 3,
      sound: false,
      desktopNotify: false,
    };

    function loadAlertRules() {
      try {
        const raw = localStorage.getItem(ALERT_RULES_KEY);
        if (raw) return { ...DEFAULT_ALERT_RULES, ...JSON.parse(raw) };
      } catch {}
      return { ...DEFAULT_ALERT_RULES };
    }

    function saveAlertRules(rules) {
      try { localStorage.setItem(ALERT_RULES_KEY, JSON.stringify(rules)); } catch {}
    }

    const alertEngine = {
      rules: loadAlertRules(),
      history: [],
      unread: 0,
      cooldowns: new Map(), // `${cid}:${key}` -> lastTsMs
      seenDrops: new Set(),
      baselines: new Map(), // cid -> { failureCount, ctxAbove, initialized }
    };

    function playAlertChime() {
      try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        const ctx = new AudioCtx();
        const now = ctx.currentTime;
        const notes = [587.33, 880.0];
        notes.forEach((freq, idx) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, now + idx * 0.13);
          gain.gain.setValueAtTime(0.001, now + idx * 0.13);
          gain.gain.exponentialRampToValueAtTime(0.08, now + idx * 0.13 + 0.02);
          gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.13 + 0.22);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(now + idx * 0.13);
          osc.stop(now + idx * 0.13 + 0.24);
        });
        setTimeout(() => { try { ctx.close(); } catch {} }, 600);
      } catch {}
    }

    function sendDesktopNotification(title, body) {
      try {
        if (typeof Notification === 'undefined') return;
        if (Notification.permission === 'granted') {
          new Notification(title, { body, silent: true });
        }
      } catch {}
    }

    function syncAlertBellBadge() {
      const dot = $('alertBellDot');
      const btn = $('alertBellBtn');
      if (dot) {
        dot.textContent = alertEngine.unread > 9 ? '9+' : String(alertEngine.unread || '');
        dot.classList.toggle('show', alertEngine.unread > 0);
      }
      if (btn) btn.classList.toggle('active', alertEngine.rules.enabled && alertEngine.unread > 0);
    }

    function fireProactiveAlert({ cid, key, level, title, detail, targetTab }) {
      const cdKey = `${cid}:${key}`;
      const now = Date.now();
      const prev = alertEngine.cooldowns.get(cdKey) || 0;
      if (now - prev < 180_000) return;
      alertEngine.cooldowns.set(cdKey, now);

      alertEngine.history.unshift({
        id: `${now}-${key}`,
        ts: Math.floor(now / 1000),
        level,
        title,
        detail,
        targetTab: targetTab || 'live',
      });
      if (alertEngine.history.length > 30) alertEngine.history.pop();
      alertEngine.unread++;
      syncAlertBellBadge();
      showToast(`⚠ ${title}`);

      if (alertEngine.rules.sound) playAlertChime();
      if (alertEngine.rules.desktopNotify) sendDesktopNotification(`AGY Context · ${title}`, detail);
      if (typeof window.__agyRenderAlertHistory === 'function') window.__agyRenderAlertHistory();
    }

    function evaluateProactiveAlerts(data) {
      if (!alertEngine.rules.enabled || !data?.active || !data.session) return;
      const cid = data.session.conversation_id;
      const isRunning = Boolean(data.session.is_running);
      const stats = data.stats || {};
      const ctx = data.context || {};
      const r = alertEngine.rules;

      // First snapshot for a session only establishes the baseline so historical drops/retries never false-alarm on open
      let base = alertEngine.baselines.get(cid);
      if (!base) {
        const drops = Array.isArray(ctx.cache_drop_events) ? ctx.cache_drop_events : [];
        for (const ev of drops) alertEngine.seenDrops.add(`${cid}:${ev.step_index}`);
        base = {
          failureCount: Number(stats.failure_count || 0),
          ctxAbove: r.ctxPct > 0 && Number(ctx.usage_pct || 0) >= r.ctxPct,
          initialized: true,
        };
        alertEngine.baselines.set(cid, base);
        return;
      }

      if (isRunning && r.silenceSec > 0 && Number(stats.silence_seconds || 0) >= r.silenceSec) {
        fireProactiveAlert({
          cid,
          key: 'silence',
          level: 'critical',
          title: tr(`会话已静默 ${fmtDuration(stats.silence_seconds)}`, `Session stalled for ${fmtDuration(stats.silence_seconds)}`),
          detail: tr('请检查是否触发命令卡死、网络代理断连或待确认弹窗。', 'Check for a blocked command, proxy disconnect, or pending prompt.'),
          targetTab: 'live',
        });
      }

      const nowCtxAbove = r.ctxPct > 0 && Number(ctx.usage_pct || 0) >= r.ctxPct;
      if (nowCtxAbove && !base.ctxAbove) {
        base.ctxAbove = true;
        fireProactiveAlert({
          cid,
          key: 'ctx_pct',
          level: 'warning',
          title: tr(`上下文占用已达 ${ctx.usage_pct}%`, `Context usage reached ${ctx.usage_pct}%`),
          detail: tr(`建议执行 /compact 压缩上下文（当前 ${fmtNum(ctx.active_context_tokens)}）。`, `Consider running /compact (${fmtNum(ctx.active_context_tokens)} active).`),
          targetTab: 'context',
        });
      } else if (!nowCtxAbove) {
        base.ctxAbove = false;
      }

      if (r.cacheDropBelow > 0 && Array.isArray(ctx.cache_drop_events) && ctx.cache_drop_events.length) {
        const latestDrop = ctx.cache_drop_events[0];
        const hitPct = Math.round(Number(latestDrop.hit_rate || 0) * 100);
        const dropKey = `${cid}:${latestDrop.step_index}`;
        if (hitPct < r.cacheDropBelow && !alertEngine.seenDrops.has(dropKey)) {
          alertEngine.seenDrops.add(dropKey);
          fireProactiveAlert({
            cid,
            key: `cdrop_${latestDrop.step_index}`,
            level: 'warning',
            title: tr(`缓存命中跌至 ${hitPct}%（${latestDrop.cause_label}）`, `Cache hit dropped to ${hitPct}% (${latestDrop.cause_code})`),
            detail: latestDrop.cause_detail || tr('点击前往上下文页查看归因详情。', 'Open Context tab to inspect root cause.'),
            targetTab: 'context',
          });
        }
      }

      const curFail = Number(stats.failure_count || 0);
      if (isRunning && r.retryCount > 0 && curFail >= r.retryCount && curFail > base.failureCount) {
        base.failureCount = curFail;
        fireProactiveAlert({
          cid,
          key: 'retries',
          level: 'critical',
          title: tr(`累计失败重试已达 ${curFail} 次`, `API retries reached ${curFail}`),
          detail: stats.last_error?.summary || tr('上游模型可能处于限流或网络抖动状态。', 'Upstream model may be rate-limited or unstable.'),
          targetTab: 'live',
        });
      } else if (curFail > base.failureCount) {
        base.failureCount = curFail;
      }
    }

    function initAlertController() {
      const modalHtml = `
        <div id="alertBackdrop" class="upd-backdrop" role="dialog" aria-modal="true" aria-label="主动异常提醒设置">
          <div class="upd-modal" style="max-width:480px">
            <div class="upd-hdr">
              <div class="upd-title" id="alertModalTitle">${tr('主动异常提醒规则', 'Proactive Alert Rules')}</div>
              <button id="alertClose" class="upd-close" title="关闭 (Esc)">×</button>
            </div>
            <div class="rule-grid" id="alertRulesBox"></div>
            <div style="display:flex;align-items:center;justify-content:space-between;margin-top:4px">
              <span style="font-size:11px;font-weight:700;color:var(--text-muted)" id="alertHistTitle">${tr('本会话提醒记录', 'Triggered Alerts')}</span>
              <button class="chip" id="alertBtnClear">${tr('清空记录', 'Clear')}</button>
            </div>
            <div class="alert-hist" id="alertHistList"></div>
          </div>
        </div>`;
      document.body.insertAdjacentHTML('beforeend', modalHtml);

      const backdrop = $('alertBackdrop');
      const rulesBox = $('alertRulesBox');
      const histList = $('alertHistList');

      function renderRulesForm() {
        const r = alertEngine.rules;
        const tEl = $('alertModalTitle');
        if (tEl) tEl.textContent = tr('主动异常提醒规则', 'Proactive Alert Rules');
        const hEl = $('alertHistTitle');
        if (hEl) hEl.textContent = tr('本会话提醒记录', 'Triggered Alerts');
        const cEl = $('alertBtnClear');
        if (cEl) cEl.textContent = tr('清空记录', 'Clear');

        const opt = (vals, cur, fmt) => vals.map((v) => `<option value="${v}" ${Number(cur) === v ? 'selected' : ''}>${v === 0 ? tr('关闭', 'Off') : fmt(v)}</option>`).join('');
        rulesBox.innerHTML = `
          <div class="rule-row">
            <label><input type="checkbox" id="ruleEnabled" ${r.enabled ? 'checked' : ''} /> <strong>${tr('启用主动异常提醒', 'Enable Proactive Alerts')}</strong></label>
            <span style="font-size:10px;color:var(--text-dim)">${tr('同规则 3 分钟冷却防刷屏', '3m cooldown per rule')}</span>
          </div>
          <div class="rule-row">
            <span>${tr('静默卡死提醒阈值', 'Stall Silence Threshold')}</span>
            <select class="rule-sel" id="ruleSilence">${opt([0, 30, 60, 90, 180], r.silenceSec, (v) => `${v}s`)}</select>
          </div>
          <div class="rule-row">
            <span>${tr('上下文窗口压缩预警', 'Context Compaction Line')}</span>
            <select class="rule-sel" id="ruleCtx">${opt([0, 60, 75, 80, 90], r.ctxPct, (v) => `${v}%`)}</select>
          </div>
          <div class="rule-row">
            <span>${tr('缓存跌落告警阈值', 'Cache Hit Drop Below')}</span>
            <select class="rule-sel" id="ruleCache">${opt([0, 40, 50, 65], r.cacheDropBelow, (v) => `< ${v}%`)}</select>
          </div>
          <div class="rule-row">
            <span>${tr('累计失败重试阈值', 'Retry Storm Threshold')}</span>
            <select class="rule-sel" id="ruleRetry">${opt([0, 2, 3, 5], r.retryCount, (v) => `>= ${v}`)}</select>
          </div>
          <div class="rule-row">
            <label><input type="checkbox" id="ruleSound" ${r.sound ? 'checked' : ''} /> ${tr('柔和双音提示音 (Web Audio)', 'Soft Chime Sound (Web Audio)')}</label>
            <button class="chip" id="ruleTestChime">${tr('试听', 'Test')}</button>
          </div>
          <div class="rule-row">
            <label><input type="checkbox" id="ruleDesktop" ${r.desktopNotify ? 'checked' : ''} /> ${tr('系统桌面通知 (可选)', 'Desktop Notification (Opt-in)')}</label>
            <span style="font-size:10px;color:var(--text-dim)">${typeof Notification !== 'undefined' ? Notification.permission : 'N/A'}</span>
          </div>`;

        const bindRule = () => {
          alertEngine.rules = {
            enabled: $('ruleEnabled').checked,
            silenceSec: Number($('ruleSilence').value),
            ctxPct: Number($('ruleCtx').value),
            cacheDropBelow: Number($('ruleCache').value),
            retryCount: Number($('ruleRetry').value),
            sound: $('ruleSound').checked,
            desktopNotify: $('ruleDesktop').checked,
          };
          saveAlertRules(alertEngine.rules);
          syncAlertBellBadge();
        };
        ['ruleEnabled', 'ruleSilence', 'ruleCtx', 'ruleCache', 'ruleRetry', 'ruleSound'].forEach((id) => {
          $(id)?.addEventListener('change', bindRule);
        });
        $('ruleDesktop')?.addEventListener('change', async () => {
          if ($('ruleDesktop').checked && typeof Notification !== 'undefined' && Notification.permission === 'default') {
            try { await Notification.requestPermission(); } catch {}
          }
          bindRule();
          renderRulesForm();
        });
        $('ruleTestChime')?.addEventListener('click', () => {
          playAlertChime();
          showToast(tr('已播放柔和提示音', 'Played test chime'));
        });
      }

      function renderAlertHistory() {
        if (!histList) return;
        if (!alertEngine.history.length) {
          histList.innerHTML = `<div style="font-size:11px;color:var(--text-dim);text-align:center;padding:12px">${tr('暂无触发记录，当前会话运行平稳。', 'No alerts triggered yet. Session looks healthy.')}</div>`;
          return;
        }
        histList.innerHTML = alertEngine.history.map((h) => `
          <div class="list-item clickable" data-alert-tab="${esc(h.targetTab)}" style="border-left:3px solid ${h.level === 'critical' ? 'var(--red-strong)' : 'var(--yellow)'}">
            <div class="list-top">
              <span class="badge ${h.level === 'critical' ? 'badge-error' : 'badge-user'}">${h.level === 'critical' ? tr('严重', 'Crit') : tr('预警', 'Warn')}</span>
              <span class="list-name" style="font-size:11px">${esc(h.title)}</span>
              <span class="step-time">${fmtTime(h.ts)}</span>
            </div>
            <div class="list-path">${esc(h.detail)}</div>
          </div>`).join('');
        histList.querySelectorAll('[data-alert-tab]').forEach((el) => {
          el.addEventListener('click', () => {
            backdrop.classList.remove('open');
            switchTab(el.dataset.alertTab);
          });
        });
      }

      window.__agyRenderAlertHistory = renderAlertHistory;
      window.__agyRefreshAlertsI18n = () => { renderRulesForm(); renderAlertHistory(); };

      function openAlerts() {
        alertEngine.unread = 0;
        syncAlertBellBadge();
        renderRulesForm();
        renderAlertHistory();
        backdrop.classList.add('open');
      }
      function closeAlerts() { backdrop.classList.remove('open'); }

      $('alertBellBtn')?.addEventListener('click', () => (backdrop.classList.contains('open') ? closeAlerts() : openAlerts()));
      $('alertClose')?.addEventListener('click', closeAlerts);
      backdrop.addEventListener('click', (e) => { if (e.target === backdrop) closeAlerts(); });
      $('alertBtnClear')?.addEventListener('click', () => {
        alertEngine.history = [];
        alertEngine.unread = 0;
        syncAlertBellBadge();
        renderAlertHistory();
      });

      syncAlertBellBadge();
    }
