    // ---------- COMMAND PALETTE (⌘K / Ctrl+K Quick Command Center) ----------
    function initCommandPalette() {
      const html = `
        <div id="cmdkBackdrop" class="cmdk-backdrop" role="dialog" aria-modal="true" aria-label="Command Palette">
          <div class="cmdk-box">
            <div class="cmdk-top">
              <span class="cmdk-ico">⌘</span>
              <input id="cmdkInput" class="cmdk-input" type="text" autocomplete="off" spellcheck="false" />
              <span class="kbd">Esc</span>
            </div>
            <div id="cmdkList" class="cmdk-list"></div>
            <div class="cmdk-foot">
              <span><span class="kbd">↑</span> <span class="kbd">↓</span> ${tr('选择', 'Navigate')}</span>
              <span><span class="kbd">Tab</span> ${tr('跳组', 'Group')}</span>
              <span><span class="kbd">↵</span> ${tr('执行', 'Run')}</span>
              <span><span class="kbd">#N</span> ${tr('直达步骤', 'Step')}</span>
            </div>
          </div>
        </div>`;
      document.body.insertAdjacentHTML('beforeend', html);

      const backdrop = $('cmdkBackdrop');
      const input = $('cmdkInput');
      const listEl = $('cmdkList');
      let curItems = [];
      let activeIdx = 0;

      const RECENT_KEY = 'agy_ctx_recent_cmdk';
      function getRecentIds() {
        try {
          const arr = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
          return Array.isArray(arr) ? arr.slice(0, 3) : [];
        } catch (_) { return []; }
      }
      function rememberId(id) {
        if (!id) return;
        const next = [id, ...getRecentIds().filter((x) => x !== id)].slice(0, 3);
        try { localStorage.setItem(RECENT_KEY, JSON.stringify(next)); } catch (_) {}
      }
      function hlCmdk(text, query) {
        const raw = String(text ?? '');
        const q = String(query || '').trim();
        if (!q || /^#?\d+$/.test(q)) return esc(raw);
        const toks = q.split(/\s+/).filter(Boolean).slice(0, 5);
        if (!toks.length) return esc(raw);
        try {
          const re = new RegExp(`(${toks.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'gi');
          let out = '';
          let last = 0;
          for (const m of raw.matchAll(re)) {
            const idx = m.index ?? 0;
            if (idx > last) out += esc(raw.slice(last, idx));
            out += `<mark>${esc(m[0])}</mark>`;
            last = idx + m[0].length;
          }
          if (last < raw.length) out += esc(raw.slice(last));
          return out || esc(raw);
        } catch (_) {
          return esc(raw);
        }
      }

      function buildPaletteItems(rawQuery) {
        const q = String(rawQuery || '').trim();
        const ql = q.toLowerCase();
        const items = [];
        const data = state.lastData || {};

        // 1. Direct #step jump when user types a number or #123
        const stepM = /^#?(\d+)$/.exec(q);
        if (stepM) {
          const idx = Number(stepM[1]);
          items.push({
            id: '',
            group: tr('直达', 'Jump'),
            title: tr(`跳转到步骤 #${idx}`, `Jump to step #${idx}`),
            sub: tr('在实时流中定位并高亮该步骤', 'Locate & highlight in Live Tail'),
            badge: `#${idx}`,
            run: () => jumpToLiveStep(idx),
          });
        }

        // 2. Smart contextual actions
        if (data.health?.smart_compact_cmd) {
          items.push({
            id: 'act:compact',
            group: tr('智能处方', 'Smart Actions'),
            title: tr('复制定制 /compact 压缩指令', 'Copy Tailored /compact Command'),
            sub: `${tr('健康分', 'Health')} ${data.health.score}/100 (${data.health.grade})`,
            badge: '/compact',
            kw: 'compact health doctor compress 压缩 处方',
            run: () => copyWithFeedback(data.health.smart_compact_cmd, null, tr('已复制定制 /compact 指令', 'Copied tailored /compact')),
          });
        }
        if (data.stats?.last_error?.idx) {
          items.push({
            id: 'act:lasterr',
            group: tr('智能处方', 'Smart Actions'),
            title: tr(`定位最近一次失败 (#${data.stats.last_error.idx})`, `Jump to Latest Error (#${data.stats.last_error.idx})`),
            sub: String(data.stats.last_error.summary || '').slice(0, 60),
            badge: 'Error',
            kw: 'error retry fail 报错 失败',
            run: () => jumpToLiveStep(data.stats.last_error.idx),
          });
        }
        const heaviest0 = data.context?.heaviest_steps?.[0];
        if (heaviest0) {
          items.push({
            id: 'act:heavy',
            group: tr('智能处方', 'Smart Actions'),
            title: tr(`定位最占上下文步骤 (#${heaviest0.step_index})`, `Jump to Heaviest Step (#${heaviest0.step_index})`),
            sub: `${heaviest0.label} · ≈${fmtNum(heaviest0.approx_tokens)} tok`,
            badge: 'Heavy',
            kw: 'heavy bloat token 最重 上下文',
            run: () => jumpToLiveStep(heaviest0.step_index),
          });
        }
        if ((data.context?.cache_drop_events || []).length) {
          items.push({
            id: 'act:drops',
            group: tr('智能处方', 'Smart Actions'),
            title: tr('查看缓存跌落根因归因', 'Inspect Cache Drop Root Causes'),
            sub: `${data.context.cache_drop_events.length} ${tr('次跌落', 'drops')}`,
            badge: 'Cache',
            kw: 'cache drop 缓存 跌落 归因',
            run: () => {
              switchTab('context');
              setTimeout(() => $('ctxCacheDropCard')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
            },
          });
        }

        // 3. Navigation tabs
        const navs = [
          ['live', tr('切换至：实时流', 'Tab: Live Tail'), '1', 'live tail stream 实时流'],
          ['context', tr('切换至：上下文 & 健康体检', 'Tab: Context & Health'), '2', 'context cache health 上下文 健康'],
          ['turns', tr('切换至：轮次统计 & 甘特图', 'Tab: Turns & Gantt'), '3', 'turns gantt stats 统计 轮次'],
          ['fleet', tr('切换至：多 Agent 编队', 'Tab: Multi-Agent Fleet'), '4', 'fleet agent subagent 编队'],
          ['activity', tr('切换至：命令 & 文件 Diff', 'Tab: Commands & Files'), '5', 'commands files diff 命令 文件'],
        ];
        for (const [tabId, title, kbd, kw] of navs) {
          items.push({ id: `tab:${tabId}`, group: tr('标签导航', 'Navigation'), title, sub: '', badge: kbd, kw, run: () => switchTab(tabId) });
        }

        // 4. Core actions & preferences
        if (data.session?.conversation_id) {
          const isStar = Boolean(data.note_meta?.starred);
          items.push({
            id: 'act:star',
            group: tr('常用操作', 'Actions'),
            title: isStar ? tr('取消当前会话星标', 'Unstar Current Session') : tr('为当前会话打星标', 'Star Current Session'),
            sub: tr('仅保存在本地 ~/.agy-context-notes.json', 'Saved locally to ~/.agy-context-notes.json'),
            badge: isStar ? '★' : '☆',
            kw: 'star bookmark note 收藏 星标 批注',
            run: () => {
              const nextStar = !isStar;
              const safeFetch = window.sidecar?.fetch ? window.sidecar.fetch : fetch;
              safeFetch('/api/notes', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ conversation_id: data.session.conversation_id, starred: nextStar }),
              }).then(() => {
                if (state.lastData) state.lastData.note_meta = { ...(state.lastData.note_meta || {}), starred: nextStar };
                showToast(nextStar ? tr('★ 已为当前会话打星标', '★ Session starred') : tr('☆ 已取消会话星标', '☆ Star removed'));
              }).catch(() => {});
            },
          });
        }
        items.push(
          {
            id: 'act:export',
            group: tr('常用操作', 'Actions'),
            title: tr('导出复盘报告（Markdown / JSON / HTML）', 'Export Report (Markdown / JSON / HTML)'),
            sub: tr('含默认隐私脱敏与独立可交互 HTML', 'Redacted MD, JSON & standalone HTML'),
            badge: 'e',
            kw: 'export markdown html json report 导出 报告',
            run: () => { if (typeof window.__agyOpenExport === 'function') window.__agyOpenExport(); },
          },
          {
            id: 'act:alerts',
            group: tr('常用操作', 'Actions'),
            title: tr('打开主动异常提醒规则', 'Open Proactive Alert Rules'),
            sub: tr('静默卡死 / 压缩线 / 缓存跌落 / 重试阈值', 'Silence / Compaction / Cache / Retries'),
            badge: '🔔',
            kw: 'alert bell notification sound 提醒 告警 铃铛',
            run: () => $('alertBellBtn')?.click(),
          },
          {
            id: 'pref:theme',
            group: tr('偏好设置', 'Preferences'),
            title: tr('切换主题（跟随宿主 / 深色 / 浅色）', 'Cycle Theme (Auto / Dark / Light)'),
            sub: '',
            badge: 't',
            kw: 'theme dark light auto 主题 深色 浅色',
            run: () => {
              if (typeof window.__agyGetThemePref === 'function' && typeof window.__agySetThemePref === 'function') {
                const cur = window.__agyGetThemePref();
                const next = cur === 'auto' ? 'dark' : (cur === 'dark' ? 'light' : 'auto');
                window.__agySetThemePref(next);
                showToast(tr(`主题已切换：${next}`, `Theme: ${next}`));
              }
            },
          },
          {
            id: 'pref:lang',
            group: tr('偏好设置', 'Preferences'),
            title: tr('切换中英文界面 (中文 / English)', 'Toggle Language (中文 / English)'),
            sub: '',
            badge: 'l',
            kw: 'language lang english chinese i18n 语言 英文 中文',
            run: () => toggleUiLang(),
          },
          {
            id: 'pref:ccy',
            group: tr('偏好设置', 'Preferences'),
            title: tr('切换费用币种 ($ USD / ¥ CNY)', 'Toggle Currency ($ USD / ¥ CNY)'),
            sub: '',
            badge: state.currency === 'CNY' ? '¥' : '$',
            kw: 'currency usd cny cost 币种 人民币 美元',
            run: () => {
              state.currency = state.currency === 'CNY' ? 'USD' : 'CNY';
              try { localStorage.setItem('agy_ctx_ccy', state.currency); } catch {}
              state.lastCtxSig = ''; state.lastFleetSig = '';
              if (state.lastData) render(state.lastData);
              showToast(state.currency === 'CNY' ? '¥ CNY' : '$ USD');
            },
          },
          {
            id: 'pref:split',
            group: tr('偏好设置', 'Preferences'),
            title: tr('重置所有宽屏分栏比例', 'Reset All Wide Split Ratios'),
            sub: tr('恢复默认黄金左右分栏宽度', 'Restore default left/right column widths'),
            badge: '⇔',
            kw: 'split resize reset layout 分栏 重置 宽度',
            run: () => {
              try { localStorage.removeItem('agy_ctx_splits'); } catch (_) {}
              for (const [k, d] of [['live', 42], ['context', 54], ['turns', 52], ['fleet', 48], ['activity', 44]]) {
                document.documentElement.style.setProperty(`--split-${k}`, `${(d / 100).toFixed(3)}fr ${((100 - d) / 100).toFixed(3)}fr`);
                document.querySelectorAll(`.split-resizer[data-split-key="${k}"]`).forEach((h) => h.style.setProperty('--resizer-x', `${d}%`));
              }
              showToast(tr('已重置所有分栏比例', 'Reset all split ratios'));
            },
          },
          {
            id: 'act:refresh',
            group: tr('常用操作', 'Actions'),
            title: tr('立即刷新会话数据', 'Refresh Session Telemetry'),
            sub: '',
            badge: 'r',
            kw: 'refresh reload 刷新',
            run: () => { fetchActivity(); showToast(tr('正在刷新数据…', 'Refreshing…')); },
          },
        );

        // 5. Recent sessions switcher
        for (const s of (data.sessions || []).slice(0, 12)) {
          const isCur = s.conversation_id === data.session?.conversation_id;
          items.push({
            id: `sess:${s.conversation_id}`,
            group: tr('切换会话', 'Switch Session'),
            title: `${s.is_running ? '● ' : '○ '}${s.title}`,
            sub: `${isCur ? tr('当前会话 · ', 'Current · ') : ''}#${s.step_count} ${tr('步', 'steps')}`,
            badge: s.is_running ? tr('运行中', 'Live') : s.conversation_id.slice(0, 6),
            kw: `session switch ${s.title} ${s.conversation_id}`,
            run: () => selectSession(s.conversation_id, true),
          });
        }

        if (!ql) {
          const recIds = getRecentIds();
          const recItems = [];
          const byId = new Map(items.filter((x) => x.id).map((x) => [x.id, x]));
          for (const rid of recIds) {
            const hit = byId.get(rid);
            if (hit) recItems.push({ ...hit, group: tr('最近使用', 'Recent') });
          }
          const recSet = new Set(recItems.map((x) => x.id));
          return [...recItems, ...items.filter((x) => !recSet.has(x.id))].slice(0, 16);
        }
        const toks = ql.split(/\s+/).filter(Boolean);
        return items.filter((it) => {
          const hay = `${it.group} ${it.title} ${it.sub} ${it.badge || ''} ${it.kw || ''}`.toLowerCase();
          return toks.every((t) => hay.includes(t));
        }).slice(0, 16);
      }

      function syncActiveRow() {
        const rows = listEl.querySelectorAll('.cmdk-item');
        rows.forEach((el, j) => el.classList.toggle('active', j === activeIdx));
        rows[activeIdx]?.scrollIntoView({ block: 'nearest' });
      }

      function jumpNextGroup() {
        if (!curItems.length) return;
        const curGrp = curItems[activeIdx]?.group;
        for (let step = 1; step <= curItems.length; step++) {
          const next = (activeIdx + step) % curItems.length;
          if (curItems[next].group !== curGrp) {
            activeIdx = next;
            syncActiveRow();
            return;
          }
        }
      }

      function renderList() {
        const q = input.value;
        curItems = buildPaletteItems(q);
        if (activeIdx >= curItems.length) activeIdx = Math.max(0, curItems.length - 1);
        if (!curItems.length) {
          listEl.innerHTML = `<div class="cmdk-empty">${tr('没有匹配的命令或会话', 'No matching commands or sessions')}</div>`;
          return;
        }
        let lastGroup = '';
        listEl.innerHTML = curItems.map((it, i) => {
          const grpHdr = it.group !== lastGroup ? `<div class="cmdk-grp">${esc(it.group)}</div>` : '';
          lastGroup = it.group;
          return `${grpHdr}<div class="cmdk-item${i === activeIdx ? ' active' : ''}" data-cmdk-idx="${i}">
            <div class="cmdk-item-main">
              <div class="cmdk-item-title">${hlCmdk(it.title, q)}</div>
              ${it.sub ? `<div class="cmdk-item-sub">${hlCmdk(it.sub, q)}</div>` : ''}
            </div>
            ${it.badge ? `<span class="cmdk-badge">${hlCmdk(it.badge, q)}</span>` : ''}
          </div>`;
        }).join('');
        listEl.querySelectorAll('[data-cmdk-idx]').forEach((row) => {
          row.addEventListener('mouseenter', () => {
            activeIdx = Number(row.dataset.cmdkIdx);
            listEl.querySelectorAll('.cmdk-item').forEach((el, j) => el.classList.toggle('active', j === activeIdx));
          });
          row.addEventListener('click', () => runAt(Number(row.dataset.cmdkIdx)));
        });
      }

      function runAt(idx) {
        const it = curItems[idx];
        if (it?.id) rememberId(it.id);
        closePalette();
        if (it && typeof it.run === 'function') it.run();
      }

      function openPalette() {
        input.placeholder = tr('输入命令、会话名或 #步骤号…', 'Type a command, session name, or #step…');
        input.value = '';
        activeIdx = 0;
        renderList();
        backdrop.classList.add('open');
        setTimeout(() => input.focus(), 10);
      }

      function closePalette() {
        backdrop.classList.remove('open');
      }

      window.__agyOpenPalette = openPalette;
      window.__agyClosePalette = closePalette;

      backdrop.addEventListener('click', (e) => { if (e.target === backdrop) closePalette(); });
      input.addEventListener('input', () => { activeIdx = 0; renderList(); });
      input.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          if (curItems.length) { activeIdx = (activeIdx + 1) % curItems.length; syncActiveRow(); }
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          if (curItems.length) { activeIdx = (activeIdx - 1 + curItems.length) % curItems.length; syncActiveRow(); }
        } else if (e.key === 'Tab') {
          e.preventDefault();
          jumpNextGroup();
        } else if (e.key === 'Enter') {
          e.preventDefault();
          runAt(activeIdx);
        } else if (e.key === 'Escape') {
          e.preventDefault();
          closePalette();
        }
      });

      document.addEventListener('keydown', (e) => {
        if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
          e.preventDefault();
          backdrop.classList.contains('open') ? closePalette() : openPalette();
        }
      });
    }
