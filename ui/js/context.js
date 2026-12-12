    function renderContext(data, force = false, anchorSpec = null) {
      const ctx = data?.context;
      const turns = ctx?.turns || [];
      const activeTurnIdx = (state.pinnedTurnIdx !== null && state.pinnedTurnIdx < turns.length)
        ? state.pinnedTurnIdx
        : (turns.length ? turns.length - 1 : null);
      const ctxSig = `${data?.active ? 1 : 0}|${data?.session?.conversation_id || ''}|${data?.stats?.latest_step ?? -1}|${ctx?.active_context_tokens ?? 0}|${turns.length}|${state.viewMode}|${state.ctxLimit}|${state.timelineMode}|${state.timelineGran}|${state.timelineOverlay}|${state.focusedCat || ''}|${activeTurnIdx}|${Array.from(state.openBrowserKeys).join(',')}|${state.openBrowserItemId || ''}|${state.browserRenderMode}|${state.browserSort}|${state.browserMode}|${state.browserCompare}|${state.expandAllDrops ? 1 : 0}|${state.healthOpen ? 1 : 0}|${state.roiOpen ? 1 : 0}|${state.currency}|${state.browserQuery}`;
      if (!force && ctxSig === state.lastCtxSig) return;
      state.lastCtxSig = ctxSig;
      if (!data?.active || !ctx) {
        elCtxBody.classList.remove('has-cockpit');
        elCtxBody.innerHTML = `<div class="empty-state"><div class="empty-icon">◔</div><div class="empty-title">暂无统计与上下文数据</div></div>`;
        return;
      }

      const pct = ctx.usage_pct || 0;
      const pctColor = pct >= 80 ? 'var(--red)' : (pct >= 60 ? 'var(--yellow)' : 'var(--cyan)');
      const remTxt = ctx.turns_remaining_to_80 === null
        ? '估算中'
        : (ctx.turns_remaining_to_80 === 0 ? '已达 80% 建议压缩' : `距 80% 约 ${ctx.turns_remaining_to_80} 轮`);

      const totalSpace = Math.max(1, ctx.target_limit || 512_000);
      const segs = (ctx.breakdown || []).map((b) => {
        const w = Math.max(0, (b.tokens / totalSpace) * 100);
        return `<div class="stack-seg" style="width:${w.toFixed(2)}%;background:${b.color}" title="${esc(b.label)}: ${fmtNum(b.tokens)}"></div>`;
      }).join('');
      const legends = (ctx.breakdown || []).map((b) => `
        <span class="legend-item"><span class="dot" style="background:${b.color}"></span>${esc(b.label)} ${fmtNum(b.tokens)}</span>
      `).join('');

      const mSec = ctx.model_duration_sec || 0;
      const tSec = ctx.tool_duration_sec || 0;
      const rSec = ctx.retry_duration_sec || 0;
      const totSec = Math.max(1, mSec + tSec + rSec);
      const mW = (mSec / totSec) * 100;
      const tW = (tSec / totSec) * 100;
      const rW = (rSec / totSec) * 100;

      const fTotals = data.files?.totals || {};
      const skillsLoaded = ctx.skills_loaded || [];
      const skillsHtml = skillsLoaded.length
        ? `<div class="card">
            <div class="card-hdr"><span class="card-title">技能加载 (SKILL.md)</span><span class="card-sub">${skillsLoaded.length} 个技能</span></div>
            <div style="display:flex;flex-wrap:wrap;gap:5px">${skillsLoaded.map(([sk, cnt]) => `<span class="badge" style="color:var(--purple);background:var(--purple-bg)">${esc(sk)} ×${cnt}</span>`).join('')}</div>
          </div>`
        : '';

      const modelsHtml = (ctx.model_counts || []).map((m) => `
        <div class="list-item">
          <div class="list-top">
            <span class="list-name" style="font-family:var(--mono);font-size:11px">${esc(m.name)}</span>
            <span class="badge-meta">${m.turns} 轮</span>
            <span class="badge badge-model">缓存 ${fmtPct(m.cache_hit_rate)}</span>
            ${m.avg_tps > 0 ? `<span class="badge-meta">${m.avg_tps} t/s</span>` : ''}
          </div>
        </div>
      `).join('') || `<div style="color:var(--text-dim);font-size:11px">暂无模型调用记录</div>`;

      const heavyHtml = (ctx.heaviest_steps || []).map((h) => `
        <div class="list-item clickable" data-jump-step="${h.step_index}" title="点击定位到实时流 #${h.step_index}">
          <div class="list-top">
            <span class="step-idx">#${h.step_index}</span>
            <span class="badge badge-tool">${esc(h.label)}</span>
            <span class="badge-meta" style="margin-left:auto;color:var(--yellow)">≈${fmtNum(h.approx_tokens)} tok ↗</span>
          </div>
          <div class="list-path">${esc(h.preview)}</div>
        </div>
      `).join('') || `<div style="color:var(--text-dim);font-size:11px">暂无大体积步骤</div>`;

      const dropEvents = ctx.cache_drop_events || [];
      const totalLostCache = dropEvents.reduce((acc, ev) => acc + Number(ev.lost_cache_tokens || 0), 0);
      const causeClass = (code) => {
        if (code === 'model_switch') return 'cause-model';
        if (code === 'compaction') return 'cause-compact';
        if (code === 'large_injection') return 'cause-inject';
        return '';
      };
      const causeBadge = (ev) => {
        if (ev.cause_code === 'model_switch') return `<span class="badge" style="color:var(--purple);background:var(--purple-bg)">${esc(ev.cause_label)}</span>`;
        if (ev.cause_code === 'compaction') return `<span class="badge badge-tool">${esc(ev.cause_label)}</span>`;
        if (ev.cause_code === 'large_injection') return `<span class="badge badge-error">${esc(ev.cause_label)}</span>`;
        return `<span class="badge badge-user">${esc(ev.cause_label)}</span>`;
      };
      const visibleDrops = state.expandAllDrops ? dropEvents.slice(0, 12) : dropEvents.slice(0, 2);
      const hiddenDropCount = Math.max(0, Math.min(dropEvents.length, 12) - 2);
      const cacheDropHtml = dropEvents.length
        ? `<div class="card" id="ctxCacheDropCard">
            <div class="card-hdr">
              <span class="card-title">${tr('缓存跌落归因诊断', 'Cache Drop Root-Cause Attribution')}</span>
              <span class="card-sub">${dropEvents.length} ${tr('次', 'drops')} · ${tr('估算失效', 'Invalidated')} ≈${fmtNum(totalLostCache)} tok</span>
            </div>
            <div class="row-list">${visibleDrops.map((ev) => {
              const matchedTurnIdx = turns.findIndex((t) => Number(t.step_index) === Number(ev.step_index));
              return `
                <div class="cdrop-item ${causeClass(ev.cause_code)}">
                  <div class="cdrop-top">
                    <span class="step-idx">#${ev.step_index}</span>
                    <span class="badge-meta">${tr(`第 ${ev.turn_num || 1} 轮`, `Turn #${ev.turn_num || 1}`)}</span>
                    ${causeBadge(ev)}
                    <span class="cdrop-drop">${fmtPct(ev.prev_hit_rate)} → ${fmtPct(ev.hit_rate)} (-${ev.drop_pct}%)</span>
                    <span class="badge-meta" style="margin-left:auto">${tr('失效', 'Lost')} ≈${fmtNum(ev.lost_cache_tokens)}</span>
                  </div>
                  <div class="cdrop-detail">${esc(ev.cause_detail)}</div>
                  <div class="cdrop-tip">💡 ${esc(ev.suggestion)}</div>
                  <div class="cdrop-actions">
                    ${matchedTurnIdx >= 0 ? `<button class="chip" data-pin-turn="${matchedTurnIdx}">${tr('时间线聚焦', 'Focus Timeline')}</button>` : ''}
                    <button class="chip" data-jump-step="${ev.step_index}">${tr('定位步骤', 'Jump to')} #${ev.step_index} ↗</button>
                  </div>
                </div>`;
            }).join('')}</div>
            ${hiddenDropCount > 0 ? `<button class="chip" id="btnToggleAllDrops" style="align-self:flex-start">${state.expandAllDrops ? tr('收起至最新 2 条 ▴', 'Show top 2 ▴') : tr(`展开其余 ${hiddenDropCount} 条 ▾`, `Show ${hiddenDropCount} more ▾`)}</button>` : ''}
          </div>`
        : '';

      const compEvents = ctx.compaction_events || [];
      const roi = ctx.roi || null;
      const roiSum = roi?.summary || null;
      const roiGradeCol = !roiSum ? 'var(--cyan)' : roiSum.efficiency_grade === 'A' ? 'var(--green)' : roiSum.efficiency_grade === 'B' ? 'var(--cyan)' : roiSum.efficiency_grade === 'C' ? 'var(--yellow)' : 'var(--red)';
      const roiCardHtml = roiSum
        ? `<div class="card" id="ctxRoiCard">
            <div class="card-hdr" id="btnToggleRoi" style="cursor:pointer;user-select:none">
              <span class="card-title">
                <span style="color:var(--text-dim);margin-right:4px">${state.roiOpen ? '▾' : '▸'}</span>
                ${tr('Skill / MCP 上下文黑洞审计', 'Skill / MCP Context ROI Audit')}
                <span class="badge" style="margin-left:6px;color:${roiGradeCol};border:1px solid ${roiGradeCol}">${roiSum.efficiency_grade}</span>
              </span>
              <span class="card-sub">
                ${roiSum.idle_overhead_tokens > 0 ? `${tr('冗余', 'Overhead')} ≈${fmtNum(roiSum.idle_overhead_tokens)} · ` : ''}MCP ${roiSum.idle_mcp_count}/${roiSum.total_mcp_count} ${tr('闲置', 'idle')}
              </span>
            </div>
            ${state.roiOpen ? `
              <div class="grid-3" style="margin-top:4px">
                <div class="stat-box"><span class="k">${tr('基线 / 规则', 'Baseline / Rules')}</span><span class="v">${fmtNum(roiSum.baseline_tokens)} <span style="font-size:10px;color:var(--text-muted)">(${roiSum.baseline_pct}%)</span></span></div>
                <div class="stat-box"><span class="k">${tr('MCP Schema 占用', 'MCP Schemas')}</span><span class="v">${fmtNum(roiSum.mcp_schema_tokens)} <span style="font-size:10px;color:var(--text-muted)">(${roiSum.idle_mcp_count} ${tr('闲置', 'idle')})</span></span></div>
                <div class="stat-box"><span class="k">${tr('可清理冗余', 'Idle Overhead')}</span><span class="v" style="color:${roiSum.idle_overhead_tokens > 10000 ? 'var(--yellow)' : 'var(--green)'}">≈${fmtNum(roiSum.idle_overhead_tokens)}</span></div>
              </div>
              ${(roi.black_holes || []).length ? `
                <div class="row-list" style="margin-top:6px">${roi.black_holes.map((bh) => `
                  <div class="cdrop-item ${bh.severity === 'high' ? 'cause-inject' : ''}">
                    <div class="cdrop-top">
                      <span class="badge ${bh.severity === 'high' ? 'badge-error' : bh.severity === 'medium' ? 'badge-user' : 'badge-tool'}">${bh.severity.toUpperCase()}</span>
                      <span style="font-weight:600;font-size:11.5px;flex:1">${esc(tr(bh.title, bh.title_en))}</span>
                      ${bh.step_idx ? `<button class="chip" data-jump-step="${bh.step_idx}">#${bh.step_idx} ↗</button>` : ''}
                    </div>
                    <div class="cdrop-detail">${esc(tr(bh.detail, bh.detail_en))}</div>
                    <div class="cdrop-tip">💡 ${esc(tr(bh.suggestion, bh.suggestion_en))}</div>
                  </div>`).join('')}
                </div>` : `<div style="font-size:11px;color:var(--green);padding:4px 0">✓ ${tr('未发现显著上下文黑洞或闲置 MCP 冗余', 'No significant context black holes detected')}</div>`}
              ${(roi.mcp_servers || []).length ? `
                <div style="margin-top:6px">
                  <div style="font-size:10.5px;color:var(--text-muted);margin-bottom:4px;font-weight:600">${tr('已配置 MCP 插件 ROI', 'Configured MCP Servers ROI')}</div>
                  <div class="row-list">${roi.mcp_servers.map((m) => `
                    <div class="list-item">
                      <div class="list-top">
                        <span class="list-name" style="font-family:var(--mono);font-size:11px">${esc(m.name)}</span>
                        <span class="badge-meta">${m.tool_count} tools · ≈${fmtNum(m.schema_tokens)}</span>
                        <span class="badge ${m.calls > 0 ? 'badge-model' : m.status === 'idle_overhead' ? 'badge-error' : 'badge-system'}" style="margin-left:auto">${m.calls > 0 ? `${m.calls} ${tr('次调用', 'calls')}` : tr('0 调用 · 闲置', '0 calls · idle')}</span>
                      </div>
                    </div>`).join('')}
                  </div>
                </div>` : ''}
            ` : ''}
          </div>`
        : '';
      const compHtml = compEvents.length
        ? `<div class="card">
            <div class="card-hdr"><span class="card-title">上下文压缩事件</span><span class="card-sub">${compEvents.length} 次</span></div>
            <div class="row-list">${compEvents.slice(-5).reverse().map((c) => `
              <div class="list-item">
                <div class="list-top"><span class="step-idx">#${c.idx}</span><span class="badge badge-user">压缩</span><span class="step-time">${fmtTime(c.created_ts)}</span></div>
                <div class="list-path">${esc(c.preview)}</div>
              </div>`).join('')}</div>
          </div>`
        : '';

      const activeTurn = activeTurnIdx !== null ? turns[activeTurnIdx] : null;
      const defaultTip = activeTurn
        ? `已选 #${activeTurn.step_index} · 窗口 ${fmtNum(activeTurn.total)} · Δ${activeTurn.delta >= 0 ? '+' : ''}${fmtNum(activeTurn.delta)} · 缓存 ${fmtPct(activeTurn.cache_hit_rate)}`
        : '点击柱条查看每轮明细';

      const tsum = ctx.timing_summary || { wait_s: 0, gen_s: 0, tool_s: 0, retry_s: 0, total_s: mSec + tSec + rSec, segments: [] };
      const tokDonut = buildDonutSvg(
        (ctx.breakdown || []).filter((b) => b.key !== 'remaining').map((b) => ({ color: b.color, val: b.tokens })),
        fmtNum(ctx.cumulative_tokens),
        '总用量'
      );
      const timeDonut = buildDonutSvg(
        [
          { color: '#3b82f6', val: tsum.wait_s },
          { color: '#a855f7', val: tsum.gen_s },
          { color: '#22c55e', val: tsum.tool_s },
          { color: '#ef4444', val: tsum.retry_s },
        ],
        fmtDuration(tsum.total_s),
        '总耗时'
      );
      const segColorMap = { wait: '#3b82f6', gen: '#a855f7', tool: '#22c55e', retry: '#ef4444' };
      const execStripHtml = (tsum.segments || []).map(([k, v]) => `<div style="flex:${Math.max(0.2, v)};background:${segColorMap[k]||'#64748b'}" title="${k}: ${v}s"></div>`).join('');

      const browserCats = (ctx.browser_categories && ctx.browser_categories.length) ? ctx.browser_categories : (ctx.context_browser || []);
      const focusedCatObj = state.focusedCat ? browserCats.find((b) => b.key === state.focusedCat) : null;
      const activeCatsSnap = activeTurn?.cats || null;
      const activeDiffSnap = state.browserCompare === 'turn'
        ? (activeTurn?.turn_diff_cats || activeTurn?.delta_cats || null)
        : (activeTurn?.step_diff_cats || activeTurn?.delta_cats || null);
      const estTotal = browserCats.reduce((sum, b) => sum + (activeCatsSnap ? Number(activeCatsSnap[b.key] || 0) : Number(b.approx_tokens || 0)), 0);
      const propBarHtml = browserCats.map((b) => {
        const val = activeCatsSnap ? Number(activeCatsSnap[b.key] || 0) : Number(b.approx_tokens || 0);
        const w = estTotal > 0 ? Math.max(0.6, (val / estTotal) * 100) : 0;
        const dim = state.focusedCat && state.focusedCat !== b.key ? 'dim' : '';
        return `<div class="cb-prop-seg ${dim}" data-focus-cat="${esc(b.key)}" style="width:${w.toFixed(2)}%;background:${b.color}" title="${esc(b.label)}: ≈${fmtNum(val)}"></div>`;
      }).join('');

      const cbHtml = browserCats.map((b) => {
        const open = state.openBrowserKeys.has(b.key);
        const isFocused = state.focusedCat === b.key;
        const dTok = activeDiffSnap ? Number(activeDiffSnap[b.key] || 0) : Number(b.delta_tokens || 0);
        const catTok = state.browserMode === 'delta'
          ? dTok
          : (activeCatsSnap ? Number(activeCatsSnap[b.key] || 0) : Number(b.approx_tokens || 0));
        const catPct = activeTurn?.total > 0 ? Math.round((Math.abs(catTok) / activeTurn.total) * 1000) / 10 : b.pct;

        let bodyHtml = '';
        if (open) {
          let items = (b.items || []).slice();
          if (activeTurn && state.pinnedTurnIdx !== null && b.key !== 'tool_def') {
            items = items.filter((it) => !it.step_idx || it.step_idx <= activeTurn.step_index);
          }
          const q = (state.browserQuery || '').trim().toLowerCase();
          if (q) {
            items = items.filter((it) =>
              `${it.title || ''} ${it.meta || ''} ${it.content || it.preview || ''}`.toLowerCase().includes(q)
            );
          }
          if (state.browserSort === 'size') items.sort((x, y) => (y.tokens || 0) - (x.tokens || 0));
          else if (state.browserSort === 'count') items.sort((x, y) => (y.count || 1) - (x.count || 1) || (y.tokens || 0) - (x.tokens || 0));
          else if (state.browserSort === 'name') items.sort((x, y) => String(x.title || '').localeCompare(String(y.title || '')));

          const itemsHtml = items.map((it) => {
            const iid = it.id || `${b.key}-${it.step_idx || it.idx}`;
            const itemOpen = state.openBrowserItemId === iid;
            const rawText = it.content || it.preview || '';
            const lineCnt = it.lines || (rawText ? rawText.split('\n').length : 0);
            return `
              <div class="cb-item">
                <div class="cb-item-hdr" data-cb-item="${esc(iid)}">
                  <span style="color:var(--text-dim)">${itemOpen ? '▾' : '▸'}</span>
                  <span style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--fg)">${esc(it.title || it.preview || '')}</span>
                  ${it.meta ? `<span class="badge-meta" style="font-size:9.5px">${esc(it.meta)}</span>` : ''}
                  <span style="font-family:var(--mono);font-size:10px;color:var(--yellow)">≈${fmtNum(it.tokens || 0)}</span>
                </div>
                ${itemOpen ? `
                  <div class="cb-viewer">
                    <div class="cb-viewer-bar">
                      <span style="color:${b.color};font-weight:700">${esc(b.label)}</span>
                      <span>· ${lineCnt} 行</span>
                      <div class="tl-seg" style="margin-left:auto">
                        <button class="${state.browserRenderMode === 'raw' ? 'active' : ''}" data-cb-rmode="raw">原文</button>
                        <button class="${state.browserRenderMode === 'md' ? 'active' : ''}" data-cb-rmode="md">Markdown</button>
                      </div>
                      <button class="chip" data-cb-copy="${esc(iid)}" style="padding:1px 6px">复制</button>
                    </div>
                    ${state.browserRenderMode === 'raw'
                      ? `<pre class="cb-viewer-raw">${esc(rawText)}</pre>`
                      : `<div class="cb-viewer-md">${renderMiniMarkdown(rawText, state.browserQuery)}</div>`}
                  </div>` : ''}
              </div>`;
          }).join('') || `<div style="color:var(--text-dim);font-size:11px;padding:6px 2px">无匹配条目</div>`;

          bodyHtml = `
            <div class="cb-acc-body" style="gap:5px">
              <div class="cb-tools-bar">
                <input class="cb-search" id="cbSearchInput" placeholder="按名称、参数或内容过滤…" value="${esc(state.browserQuery)}" />
                <div class="tl-seg">
                  <button class="${state.browserSort === 'size' ? 'active' : ''}" data-cb-sort="size">按大小</button>
                  <button class="${state.browserSort === 'count' ? 'active' : ''}" data-cb-sort="count">按次数</button>
                  <button class="${state.browserSort === 'name' ? 'active' : ''}" data-cb-sort="name">按名称</button>
                </div>
              </div>
              ${itemsHtml}
            </div>`;
        }

        return `
          <div class="cb-acc ${isFocused ? 'focused' : ''}" style="border-left-color:${b.color}">
            <div class="cb-acc-hdr" data-cb-key="${esc(b.key)}">
              <span>${open ? '▾' : '▸'}</span>
              <span class="cb-acc-left">
                <span class="dot" style="background:${b.color}"></span>
                <span class="cb-acc-name" title="${esc(b.label)}">${esc(b.label)}</span>
                <span class="badge-meta">${b.count} 项</span>
                ${dTok !== 0 ? `<span style="color:${dTok > 0 ? 'var(--green)' : 'var(--cyan)'};font-family:var(--mono);font-size:9.5px;flex:0 0 auto">${dTok > 0 ? '+' : ''}${fmtNum(dTok)}</span>` : ''}
              </span>
              <span class="cb-acc-val">${state.browserMode === 'delta' && catTok > 0 ? '+' : '≈'}${fmtNum(catTok)} <span style="color:var(--text-dim)">${catPct}%</span></span>
            </div>
            ${bodyHtml}
          </div>`;
      }).join('');

      const isWideNow = document.documentElement.classList.contains('layout-wide');
      const ctxBrowserCardsHtml = `
        ${cbHtml ? `
        <div class="card" id="ctxBrowserCard">
          <div class="tl-toolbar">
            <div style="display:flex;align-items:center;gap:6px">
              <span class="card-title">${tr('上下文浏览器', 'Context Browser')}</span>
              <span class="badge-meta">${state.pinnedTurnIdx !== null && activeTurn ? `${tr('第', 'Turn ')} ${activeTurn.turn_num || activeTurnIdx + 1} ${tr('轮', '')} · #${activeTurn.step_index}` : tr('当前 · 下一次请求', 'Live · Next request')}</span>
            </div>
            <div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap">
              <span class="card-sub" style="font-family:var(--mono)">估算 ≈${fmtNum(estTotal)} / 实际 ${fmtNum(activeTurn?.total || ctx.active_context_tokens)}</span>
              <div class="tl-seg">
                <button class="${state.browserCompare === 'step' ? 'active' : ''}" data-cb-cmp="step">比前步</button>
                <button class="${state.browserCompare === 'turn' ? 'active' : ''}" data-cb-cmp="turn">比前轮</button>
              </div>
              <div class="tl-seg">
                <button class="${state.browserMode === 'full' ? 'active' : ''}" data-cb-mode="full">全量</button>
                <button class="${state.browserMode === 'delta' ? 'active' : ''}" data-cb-mode="delta">增量</button>
              </div>
            </div>
          </div>
          <div class="cb-prop-bar">${propBarHtml}</div>
          <div class="row-list">${cbHtml}</div>
        </div>` : ''}

        <div class="card" id="ctxHeavyCard">
          <div class="card-hdr"><span class="card-title">${tr('最占上下文步骤 (Top 8)', 'Heaviest Context Steps (Top 8)')}</span><span class="card-sub">${tr('按估算 Token', 'By est. tokens')}</span></div>
          <div class="row-list">${heavyHtml}</div>
        </div>
      `;

      const prevCtxLeft = elCtxBody.querySelector('.ctx-col-left');
      const prevCtxRight = elCtxBody.querySelector('.ctx-col-right');
      const prevAccBody = elCtxBody.querySelector('.cb-acc-body');
      const prevCtxAnchor = anchorSpec
        ? (anchorSpec.id ? $(anchorSpec.id) : findByData(elCtxBody, anchorSpec.attr, anchorSpec.val))
        : null;
      const ctxLeftSnap = capturePaneScroll(prevCtxLeft, prevCtxAnchor);
      const ctxRightSnap = capturePaneScroll(prevCtxRight, prevCtxAnchor);
      const ctxAccSnap = capturePaneScroll(prevAccBody, prevCtxAnchor);

      const health = data.health || null;
      const healthHtml = health ? (() => {
        const gCls = `grade-${health.grade || 'A'}`;
        const fCnt = (health.findings || []).length;
        const dimColor = (s, m) => {
          const r = m > 0 ? s / m : 1;
          return r >= 0.8 ? '#4ade80' : (r >= 0.55 ? '#38bdf8' : (r >= 0.35 ? '#facc15' : '#ef4444'));
        };
        const body = state.healthOpen ? `
          <div class="health-dims">
            ${(health.dimensions || []).map((d) => {
              const pctW = d.max > 0 ? Math.round((d.score / d.max) * 100) : 0;
              return `
                <div class="health-dim">
                  <div class="health-dim-top"><span>${esc(tr(d.label, d.label_en))}</span><strong style="font-family:var(--mono);color:var(--fg)">${d.score}/${d.max}</strong></div>
                  <div class="health-dim-bar"><div class="health-dim-fill" style="width:${pctW}%;background:${dimColor(d.score, d.max)}"></div></div>
                </div>`;
            }).join('')}
          </div>
          ${fCnt ? `<div class="row-list">${health.findings.map((f) => `
            <div class="cdrop-item ${f.severity === 'high' ? 'cause-inject' : (f.severity === 'medium' ? '' : 'cause-compact')}">
              <div class="cdrop-top">
                <span class="badge ${f.severity === 'high' ? 'badge-error' : (f.severity === 'medium' ? 'badge-user' : 'badge-tool')}">${f.severity === 'high' ? tr('高优', 'High') : (f.severity === 'medium' ? tr('建议', 'Med') : tr('提示', 'Info'))}</span>
                <strong style="font-size:11.5px;color:var(--fg)">${esc(tr(f.title, f.title_en))}</strong>
                ${f.step_idx ? `<button class="chip" data-jump-step="${f.step_idx}" style="margin-left:auto;padding:1px 6px">#${f.step_idx} ↗</button>` : ''}
              </div>
              <div class="cdrop-tip">${esc(tr(f.detail, f.detail_en))}</div>
            </div>`).join('')}</div>` : `<div style="font-size:11px;color:var(--green)">✓ ${tr('未检测到显著浪费源，当前会话上下文非常健康！', 'No major context waste detected. Session is super clean!')}</div>`}
          ${health.smart_compact_cmd ? `
            <div class="health-compact-box">
              <div class="insp-sec-hdr">
                <span>${tr('定制 /compact 减脂压缩指令', 'Tailored /compact Prompt')}</span>
                <button class="chip active" id="btnCopySmartCompact">${tr('一键复制', 'Copy Prompt')}</button>
              </div>
              <div style="font-family:var(--mono);font-size:10.5px;color:var(--code-fg);word-break:break-word;user-select:text">${esc(health.smart_compact_cmd)}</div>
            </div>` : ''}
        ` : '';
        return `
          <div class="card health-card ${gCls}" id="ctxHealthCard">
            <div class="card-hdr" id="btnToggleHealth" style="cursor:pointer;user-select:none">
              <span style="display:flex;align-items:center;gap:6px">
                <span style="color:var(--text-dim)">${state.healthOpen ? '▾' : '▸'}</span>
                <span class="card-title">${tr('会话健康度体检', 'Session Health Doctor')}</span>
                <span class="health-score-pill ${gCls}">${health.score} · ${health.grade} ${tr(health.label, health.label_en)}</span>
              </span>
              <span class="card-sub">${fCnt ? `${fCnt} ${tr('项优化建议', 'tips')}` : tr('健康', 'Healthy')} · <span style="color:var(--cyan)">${state.healthOpen ? tr('收起', 'Hide') : tr('查看处方', 'Playbook')}</span></span>
            </div>
            ${body}
          </div>`;
      })() : '';

      elCtxBody.classList.add('has-cockpit');
      elCtxBody.innerHTML = `
        <div class="ctx-cockpit">
          <div class="ctx-col-left">
            ${healthHtml}
            <div class="card">
              <div class="card-hdr">
                <span class="card-title">${tr('Token & 耗时双环总览', 'Token & Timing Overview')}</span>
                <span class="card-sub">${tr('速度', 'Speed')} ${ctx.avg_tps || 0} tok/s</span>
              </div>
              <div class="donut-grid">
                <div class="donut-row">
                  ${tokDonut}
                  <div style="display:flex;flex-direction:column;gap:3px;font-size:10.5px;font-family:var(--mono)">
                    <span style="color:var(--green)">${tr('缓存', 'Hit')} ${fmtPct(ctx.avg_cache_hit_rate)}</span>
                    <span>${tr('输出', 'Out')} ${fmtNum(ctx.total_output_tokens)}</span>
                    <span style="color:var(--text-muted)">${fmtCost(ctx.estimated_cost_usd)}${ctx.estimated_cache_savings_usd > 0 ? ` · <span style="color:var(--green)">${tr('省', 'Saved')} ${fmtCost(ctx.estimated_cache_savings_usd)}</span>` : ''}</span>
                  </div>
                </div>
                <div class="donut-row">
                  ${timeDonut}
                  <div style="display:flex;flex-direction:column;gap:2px;font-size:10px;font-family:var(--mono)">
                    <span style="color:var(--blue)">等待 ${fmtDuration(tsum.wait_s)}</span>
                    <span style="color:var(--purple)">生成 ${fmtDuration(tsum.gen_s)}</span>
                    <span style="color:var(--green)">工具 ${fmtDuration(tsum.tool_s)}</span>
                    <span style="color:var(--red)">重试 ${fmtDuration(tsum.retry_s)}</span>
                  </div>
                </div>
              </div>
              ${execStripHtml ? `<div class="exec-strip">${execStripHtml}</div>` : ''}
            </div>

            <div class="card">
              <div class="card-hdr">
                <span class="card-title">${tr('当前上下文与缓存', 'Active Context & Cache')}</span>
                <span class="card-sub">${esc(ctx.model || tr('未识别模型', 'Unknown model'))}</span>
              </div>
              <div class="ctx-kpi-2">
                <div class="stat-box">
                  <span class="k">${tr('上下文窗口', 'Context Window')} (${fmtNum(ctx.target_limit)})</span>
                  <span class="v" style="color:${pctColor}">${pct}% <span style="font-size:11px;font-weight:500">(${fmtNum(ctx.active_context_tokens)})</span></span>
                  <span class="sub">${esc(remTxt)} · ${tr('均值', 'Avg')} +${fmtNum(ctx.avg_delta_per_turn)}/${tr('轮', 'turn')}</span>
                </div>
                <div class="stat-box">
                  <span class="k">${tr('缓存命中率 (最新 / 平均)', 'Cache Hit Rate (Latest / Avg)')}</span>
                  <span class="v" style="color:var(--green)">${fmtPct(ctx.latest_cache_hit_rate)} <span style="font-size:11px;color:var(--text-muted)">/ ${fmtPct(ctx.avg_cache_hit_rate)}</span></span>
                  <span class="sub">${dropEvents.length ? `<button class="link-inline" id="btnJumpCacheDrop">${tr('缓存跌落', 'Cache drops')} ${ctx.cache_drop_count} ${tr('次', '')} ↘</button>` : `${tr('缓存跌落', 'Cache drops')} ${ctx.cache_drop_count}`} · ${tr('压缩', 'Compactions')} ${ctx.compaction_count}</span>
                </div>
              </div>
              <div class="grid-3">
                <div class="stat-box">
                  <span class="k">${tr('累计 Token', 'Cumulative Tokens')}</span>
                  <span class="v">${fmtNum(ctx.cumulative_tokens)}</span>
                  <span class="sub">${tr('输出', 'Output')} ${fmtNum(ctx.total_output_tokens)}</span>
                </div>
                <div class="stat-box">
                  <span class="k">${tr('吐字速度 TPS', 'Speed (TPS)')}</span>
                  <span class="v">${ctx.avg_tps || 0}</span>
                  <span class="sub">${tr('峰值', 'Peak')} ${ctx.peak_tps || 0} t/s</span>
                </div>
                <div class="stat-box">
                  <span class="k">${tr('估算费用 (参考)', 'Est. Cost')}</span>
                  <span class="v">${fmtCost(ctx.estimated_cost_usd)}</span>
                  <span class="sub" style="${ctx.estimated_cache_savings_usd > 0 ? 'color:var(--green)' : ''}">${ctx.estimated_cache_savings_usd > 0 ? `${tr('缓存已省', 'Saved')} ${fmtCost(ctx.estimated_cache_savings_usd)} (${ctx.cache_savings_pct || 0}%)` : tr('按模型分阶梯估算', 'Tiered model pricing')}</span>
                </div>
              </div>
              <div>
                <div class="stack-bar">${segs}</div>
                <div class="legend" style="margin-top:6px">${legends}</div>
              </div>
            </div>

            <div class="card">
              <div class="tl-toolbar">
                <div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap">
                  <span class="card-title">${tr('上下文时间线', 'Context Timeline')}</span>
                  <button class="chip ${!state.focusedCat ? 'active' : ''}" id="btnTlOverview">${tr('总览', 'Overview')}</button>
                  ${focusedCatObj ? `<span class="tl-focus-pill" id="btnClrFocus" style="border-color:${focusedCatObj.color};color:${focusedCatObj.color}" title="点击返回总览">● ${esc(focusedCatObj.label)} · ${focusedCatObj.pct}% ×</span>` : ''}
                </div>
                <div style="display:flex;align-items:center;gap:4px;flex-wrap:wrap">
                  <div class="tl-seg">
                    <button class="${state.timelineOverlay === 'dur' ? 'active' : ''}" data-tl-ov="dur">耗时</button>
                    <button class="${state.timelineOverlay === 'tps' ? 'active' : ''}" data-tl-ov="tps">吞吐率</button>
                    <button class="${state.timelineOverlay === 'cache' ? 'active' : ''}" data-tl-ov="cache">缓存</button>
                  </div>
                  <div class="tl-seg">
                    <button class="${state.timelineGran === 'step' ? 'active' : ''}" data-tl-gran="step">步骤</button>
                    <button class="${state.timelineGran === 'turn' ? 'active' : ''}" data-tl-gran="turn">轮次</button>
                  </div>
                  <div class="tl-seg">
                    <button class="${state.timelineMode === 'total' ? 'active' : ''}" data-tl-mode="total">全量</button>
                    <button class="${state.timelineMode === 'delta' ? 'active' : ''}" data-tl-mode="delta">增量</button>
                  </div>
                </div>
              </div>
              <div class="chart-wrap" id="tlWrap" style="overflow:hidden">${renderTimelineSvg(turns, state.timelineMode, activeTurnIdx, state.focusedCat, state.timelineGran, state.timelineOverlay)}</div>
              <div class="chart-tooltip" id="tlTip">
                <span>${esc(defaultTip)}</span>
                <span class="tl-tip-hint" style="color:var(--text-dim)">点击右侧/下方分类可联动聚焦曲线</span>
              </div>
              <div id="tlBrief">${renderTurnBriefHtml(activeTurn, activeTurnIdx ?? 0, turns.length)}</div>
            </div>

            <div class="ctx-narrow-slot" id="ctxNarrowSlot">${isWideNow ? '' : ctxBrowserCardsHtml}</div>
            ${roiCardHtml}
            ${cacheDropHtml}

            <div class="card">
              <div class="card-hdr">
                <span class="card-title">会话统计总览</span>
                <span class="card-sub">${turns.length} 轮模型调用</span>
              </div>
              <div class="grid-3">
                <div class="stat-box"><span class="k">用户输入 / 步骤</span><span class="v">${ctx.user_input_count || 0} <span style="font-size:11px;color:var(--text-muted)">/ ${data.stats?.total_steps || 0}</span></span></div>
                <div class="stat-box"><span class="k">工具 / 命令</span><span class="v">${ctx.tool_call_total || 0} <span style="font-size:11px;color:var(--text-muted)">/ ${data.commands?.total || 0}</span></span></div>
                <div class="stat-box"><span class="k">读 / 改写文件</span><span class="v">${fTotals.read || 0} <span style="font-size:11px;color:var(--text-muted)">/ ${(fTotals.edit || 0) + (fTotals.write || 0)}</span></span></div>
              </div>
            </div>

            <div class="card">
              <div class="card-hdr">
                <span class="card-title">耗时分布（含重试损耗）</span>
                <span class="card-sub">总计 ${fmtDuration(mSec + tSec + rSec)}</span>
              </div>
              <div class="stack-bar">
                <div class="stack-seg" style="width:${mW.toFixed(1)}%;background:#4ade80" title="模型思考/输出"></div>
                <div class="stack-seg" style="width:${tW.toFixed(1)}%;background:#38bdf8" title="工具执行"></div>
                <div class="stack-seg" style="width:${rW.toFixed(1)}%;background:#ef4444" title="失败重试白等"></div>
              </div>
              <div class="legend">
                <span class="legend-item"><span class="dot" style="background:#4ade80"></span>模型 ${fmtDuration(mSec)}</span>
                <span class="legend-item"><span class="dot" style="background:#38bdf8"></span>工具 ${fmtDuration(tSec)}</span>
                <span class="legend-item" style="${rSec > 0 ? 'color:var(--red)' : ''}"><span class="dot" style="background:#ef4444"></span>重试损耗 ${fmtDuration(rSec)}</span>
              </div>
            </div>
            ${skillsHtml}
            ${compHtml}

            <div class="card">
              <div class="card-hdr"><span class="card-title">模型分布</span><span class="card-sub">按轮次</span></div>
              <div class="row-list">${modelsHtml}</div>
            </div>
          </div>

          <div class="ctx-col-right">
            <div class="ctx-right-inner" id="ctxRightInner">${isWideNow ? ctxBrowserCardsHtml : ''}</div>
          </div>
        </div>
      `;

      // Scroll timeline to latest by default when not pinned to an earlier turn
      const tlWrap = $('tlWrap');
      if (tlWrap && state.pinnedTurnIdx === null) {
        tlWrap.scrollLeft = tlWrap.scrollWidth;
      }

      const nextCtxLeft = elCtxBody.querySelector('.ctx-col-left');
      const nextCtxRight = elCtxBody.querySelector('.ctx-col-right');
      const nextAccBody = elCtxBody.querySelector('.cb-acc-body');
      const nextCtxAnchor = anchorSpec
        ? (anchorSpec.id ? $(anchorSpec.id) : findByData(elCtxBody, anchorSpec.attr, anchorSpec.val))
        : null;
      restorePaneScroll(nextCtxLeft, ctxLeftSnap, nextCtxAnchor);
      restorePaneScroll(nextCtxRight, ctxRightSnap, nextCtxAnchor);
      restorePaneScroll(nextAccBody, ctxAccSnap, nextCtxAnchor);

      elCtxBody.querySelectorAll('[data-tl-mode]').forEach((btn) => {
        btn.addEventListener('click', () => {
          state.timelineMode = btn.dataset.tlMode;
          renderContext(state.lastData, true, { id: 'tlWrap' });
        });
      });
      elCtxBody.querySelectorAll('[data-tl-gran]').forEach((btn) => {
        btn.addEventListener('click', () => {
          state.timelineGran = btn.dataset.tlGran;
          renderContext(state.lastData, true, { id: 'tlWrap' });
        });
      });
      elCtxBody.querySelectorAll('[data-tl-ov]').forEach((btn) => {
        btn.addEventListener('click', () => {
          state.timelineOverlay = state.timelineOverlay === btn.dataset.tlOv ? 'none' : btn.dataset.tlOv;
          renderContext(state.lastData, true, { id: 'tlWrap' });
        });
      });
      const btnOverview = $('btnTlOverview');
      if (btnOverview) btnOverview.addEventListener('click', () => { state.focusedCat = null; renderContext(state.lastData, true, { id: 'tlWrap' }); });
      const btnClrFocus = $('btnClrFocus');
      if (btnClrFocus) btnClrFocus.addEventListener('click', () => { state.focusedCat = null; renderContext(state.lastData, true, { id: 'tlWrap' }); });
      elCtxBody.querySelectorAll('[data-focus-cat]').forEach((seg) => {
        seg.addEventListener('click', () => {
          const k = seg.dataset.focusCat;
          if (state.focusedCat === k) { state.focusedCat = null; }
          else { state.focusedCat = k; state.openBrowserKeys.clear(); state.openBrowserKeys.add(k); }
          renderContext(state.lastData, true, { id: 'ctxBrowserCard' });
        });
      });
      elCtxBody.querySelectorAll('[data-cb-mode]').forEach((btn) => {
        btn.addEventListener('click', () => {
          state.browserMode = btn.dataset.cbMode;
          renderContext(state.lastData, true, { id: 'ctxBrowserCard' });
        });
      });
      elCtxBody.querySelectorAll('[data-cb-cmp]').forEach((btn) => {
        btn.addEventListener('click', () => {
          state.browserCompare = btn.dataset.cbCmp;
          renderContext(state.lastData, true, { id: 'ctxBrowserCard' });
        });
      });

      const tipEl = $('tlTip');
      const briefEl = $('tlBrief');
      const tlSvg = elCtxBody.querySelector('.tl-svg');
      const hoverG = tlSvg?.querySelector('.tl-hover-g');
      const hoverLine = tlSvg?.querySelector('.tl-hover-line');
      const hoverDot = tlSvg?.querySelector('.tl-hover-dot');
      const tlHud = $('tlHud');
      elCtxBody.querySelectorAll('.tl-bar').forEach((bar) => {
        const ti = Number(bar.dataset.ti);
        bar.addEventListener('mouseenter', () => {
          const t = turns[ti];
          if (!t) return;
          const deltaStr = `${t.delta >= 0 ? '+' : ''}${fmtNum(t.delta)}`;
          if (tipEl) {
            tipEl.firstElementChild.textContent =
              `#${t.step_index} · ${tr('窗口', 'Win')} ${fmtNum(t.total)} · Δ${deltaStr} · ${tr('缓存', 'Hit')} ${fmtPct(t.cache_hit_rate)} · ${t.tps || 0} t/s${t.compacted ? tr(' [压缩]', ' [Compact]') : ''}${t.had_error ? tr(' [重试]', ' [Retry]') : ''}`;
          }
          if (hoverG && hoverLine && hoverDot) {
            const cx = bar.dataset.cx || '0';
            const cy = bar.dataset.cy || '0';
            hoverLine.setAttribute('x1', cx);
            hoverLine.setAttribute('x2', cx);
            hoverDot.setAttribute('cx', cx);
            hoverDot.setAttribute('cy', cy);
            hoverG.style.display = '';
          }
          if (tlHud) {
            const px = Number(bar.dataset.px || 50);
            tlHud.style.left = px > 54 ? '8px' : 'auto';
            tlHud.style.right = px > 54 ? 'auto' : '8px';
            tlHud.innerHTML = `<strong style="color:var(--cyan)">#${t.step_index}</strong> · ${fmtNum(t.total)} <span style="color:${t.delta < 0 ? 'var(--green)' : (t.delta > 15000 ? 'var(--yellow)' : 'var(--text-muted)')}">(${deltaStr})</span><br>${tr('缓存', 'Hit')} <span style="color:var(--green)">${fmtPct(t.cache_hit_rate)}</span> · ${t.tps || 0} t/s${t.dur_s ? ` · ${t.dur_s}s` : ''}`;
            tlHud.classList.add('show');
          }
          if (briefEl && state.pinnedTurnIdx === null) {
            briefEl.innerHTML = renderTurnBriefHtml(t, ti, turns.length);
          }
        });
        bar.addEventListener('click', () => {
          state.pinnedTurnIdx = state.pinnedTurnIdx === ti ? null : ti;
          renderContext(state.lastData, true, { id: 'tlWrap' });
        });
      });
      if (tlSvg) {
        tlSvg.addEventListener('mouseleave', () => {
          if (hoverG) hoverG.style.display = 'none';
          if (tlHud) tlHud.classList.remove('show');
        });
      }
      elCtxBody.querySelectorAll('[data-cb-key]').forEach((h) => {
        h.addEventListener('click', () => {
          const k = h.dataset.cbKey;
          if (state.openBrowserKeys.has(k)) {
            state.openBrowserKeys.delete(k);
            if (state.focusedCat === k) state.focusedCat = null;
          } else {
            state.openBrowserKeys.clear();
            state.openBrowserKeys.add(k);
            state.focusedCat = k; // Linked highlight on Context Timeline!
            state.openBrowserItemId = null;
            state.browserQuery = '';
          }
          state.lastCtxSig = '';
          renderContext(state.lastData, true, { attr: 'data-cb-key', val: k });
        });
      });
      elCtxBody.querySelectorAll('[data-cb-item]').forEach((row) => {
        row.addEventListener('click', () => {
          const iid = row.dataset.cbItem;
          state.openBrowserItemId = state.openBrowserItemId === iid ? null : iid;
          renderContext(state.lastData, true, { attr: 'data-cb-item', val: iid });
        });
      });
      elCtxBody.querySelectorAll('[data-cb-rmode]').forEach((btn) => {
        btn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          state.browserRenderMode = btn.dataset.cbRmode;
          renderContext(state.lastData, true, { id: 'ctxBrowserCard' });
        });
      });
      elCtxBody.querySelectorAll('[data-cb-sort]').forEach((btn) => {
        btn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          state.browserSort = btn.dataset.cbSort;
          renderContext(state.lastData, true, { id: 'ctxBrowserCard' });
        });
      });
      elCtxBody.querySelectorAll('[data-cb-copy]').forEach((btn) => {
        btn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          const iid = btn.dataset.cbCopy;
          let txt = '';
          for (const b of browserCats) {
            const found = (b.items || []).find((it) => (it.id || `${b.key}-${it.step_idx || it.idx}`) === iid);
            if (found) { txt = found.content || found.preview || ''; break; }
          }
          if (txt) {
            copyWithFeedback(txt, btn, tr('已复制内容到剪贴板', 'Copied to clipboard'));
          }
        });
      });
      const btnToggleHealth = $('btnToggleHealth');
      if (btnToggleHealth) {
        btnToggleHealth.addEventListener('click', () => {
          state.healthOpen = !state.healthOpen;
          renderContext(state.lastData, true, { id: 'ctxHealthCard' });
        });
      }
      const btnCopySmart = $('btnCopySmartCompact');
      if (btnCopySmart && health?.smart_compact_cmd) {
        btnCopySmart.addEventListener('click', () => {
          copyWithFeedback(health.smart_compact_cmd, btnCopySmart, tr('已复制定制 /compact 指令', 'Copied tailored /compact'));
        });
      }
      const btnJumpDrop = $('btnJumpCacheDrop');
      if (btnJumpDrop) {
        btnJumpDrop.addEventListener('click', () => {
          const card = $('ctxCacheDropCard');
          if (card) card.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
      }
      const btnToggleRoi = $('btnToggleRoi');
      if (btnToggleRoi) {
        btnToggleRoi.addEventListener('click', () => {
          state.roiOpen = !state.roiOpen;
          renderContext(state.lastData, true, { id: 'ctxRoiCard' });
        });
      }
      const btnToggleDrops = $('btnToggleAllDrops');
      if (btnToggleDrops) {
        btnToggleDrops.addEventListener('click', () => {
          state.expandAllDrops = !state.expandAllDrops;
          renderContext(state.lastData, true, { id: 'ctxCacheDropCard' });
        });
      }
      elCtxBody.querySelectorAll('[data-jump-step]').forEach((el) => {
        el.addEventListener('click', (ev) => {
          ev.stopPropagation();
          jumpToLiveStep(Number(el.dataset.jumpStep));
        });
      });
      elCtxBody.querySelectorAll('[data-pin-turn]').forEach((btn) => {
        btn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          const ti = Number(btn.dataset.pinTurn);
          if (!Number.isFinite(ti)) return;
          state.pinnedTurnIdx = ti;
          state.timelineOverlay = 'cache';
          renderContext(state.lastData, true, { id: 'tlWrap' });
          const tl = $('tlWrap');
          if (tl) tl.scrollIntoView({ behavior: 'smooth', block: 'center' });
        });
      });
      const cbSearch = $('cbSearchInput');
      if (cbSearch) {
        cbSearch.addEventListener('input', () => {
          state.browserQuery = cbSearch.value;
          const pos = cbSearch.selectionStart;
          renderContext(state.lastData, true, { id: 'cbSearchInput' });
          const nextIn = $('cbSearchInput');
          if (nextIn) { nextIn.focus(); nextIn.setSelectionRange(pos, pos); }
        });
      }
    }

