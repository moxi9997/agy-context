    // ---------- TAB 4: FLEET (dsh-context Multi-Agent Fleet Style) ----------
    function renderFleet(data, force = false, anchorSpec = null) {
      const fleet = data?.fleet || { parent: null, children: [], events: [], tasks: [] };
      const events = fleet.events || [];
      const tasks = fleet.tasks || [];
      const fSig = `${data?.active ? 1 : 0}|${data?.session?.conversation_id || ''}|${fleet.parent?.conversation_id || ''}|${fleet.children?.length || 0}|${events.length}|${tasks.length}|${state.fleetKind}|${state.fleetTaskFilter}|${state.fleetSelectedEvIdx}|${state.fleetQuery}`;
      if (!force && fSig === state.lastFleetSig) return;
      state.lastFleetSig = fSig;

      if (!data?.active || !data.session) {
        elFleetBody.classList.remove('has-cockpit');
        elFleetBody.innerHTML = `<div class="empty-state"><div class="empty-icon">◈</div><div class="empty-title">暂无编队数据</div></div>`;
        return;
      }

      const cur = data.session;
      const curCtx = data.context || {};
      const curStats = data.stats || {};
      const children = fleet.children || [];
      const membersCount = 1 + (fleet.parent ? 1 : 0) + children.length;
      const runningMembers = (cur.is_running ? 1 : 0) + (fleet.parent?.is_running ? 1 : 0) + children.filter((c) => c.is_running).length;
      const msgDelegCnt = events.filter((e) => e.kind === 'delegation' || e.kind === 'message').length;
      const workItemsCnt = tasks.length + events.filter((e) => e.kind === 'task').length;

      const curTotalSpace = Math.max(1, curCtx.target_limit || 512_000);
      const curSegs = (curCtx.breakdown || []).map((b) => `<div class="stack-seg" style="width:${Math.max(0, (b.tokens / curTotalSpace) * 100).toFixed(2)}%;background:${b.color}"></div>`).join('');
      const tsum = curCtx.timing_summary || { total_s: (curCtx.model_duration_sec || 0) + (curCtx.tool_duration_sec || 0) };

      const renderNodeCard = (m, isSelf, roleTag) => `
        <div class="agent-node-card${isSelf ? '' : ' clickable'}" ${isSelf ? '' : `data-fleet-cid="${esc(m.conversation_id)}"`}>
          <div class="list-top">
            <span class="badge ${m.is_running ? 'badge-model' : 'badge-system'}">${isSelf ? '主' : (roleTag || '子')}</span>
            <span class="list-name" style="font-size:12px">${esc(m.title)}</span>
            <span class="badge-meta">${isSelf ? '当前' : (m.is_running ? '运行中' : '跳转 →')}</span>
          </div>
          <div style="font-family:var(--mono);font-size:10.5px;color:var(--text-muted)">
            ${fmtNum(m.cumulative_tokens || m.active_context_tokens || 0)} · ${fmtCost(m.estimated_cost_usd)}
            ${m.failure_count > 0 ? `<span style="color:var(--red);margin-left:6px">重试 ${m.failure_count}</span>` : ''}
          </div>
          <div class="stack-bar" style="height:6px">${isSelf && curSegs ? curSegs : `<div class="stack-seg" style="width:${Math.min(100, m.usage_pct || 0)}%;background:var(--purple)"></div>`}</div>
          <div style="display:flex;justify-content:space-between;font-family:var(--mono);font-size:10.5px;color:var(--text-dim)">
            <span>${fmtDuration(m.total_s || 0)} · ${m.step_count || 0} 步</span>
            <span style="color:var(--green);font-weight:700">${m.usage_pct || 0}%</span>
          </div>
        </div>`;

      const selfNode = {
        conversation_id: cur.conversation_id,
        title: cur.title,
        is_running: cur.is_running,
        step_count: curStats.total_steps || cur.step_count,
        active_context_tokens: curCtx.active_context_tokens || 0,
        cumulative_tokens: curCtx.cumulative_tokens || 0,
        estimated_cost_usd: curCtx.estimated_cost_usd || 0,
        usage_pct: curCtx.usage_pct || 0,
        failure_count: curStats.failure_count || 0,
        total_s: tsum.total_s || 0,
      };

      const filteredTasks = tasks.filter((t) => state.fleetTaskFilter === 'all' || t.status === state.fleetTaskFilter);
      const taskStatusLabel = {
        in_progress: [tr('进行中', 'Active'), 'badge-tool'],
        pending: [tr('待处理', 'Pending'), 'badge-system'],
        done: [tr('已完成', 'Done'), 'badge-model'],
        failed: [tr('失败', 'Failed'), 'badge-error'],
        skipped: [tr('跳过', 'Skipped'), 'badge-system'],
      };

      const q = state.fleetQuery.trim().toLowerCase();
      const filteredEvents = events.filter((e) => {
        if (state.fleetKind !== 'all' && e.kind !== state.fleetKind) return false;
        if (q) {
          const hay = `#${e.idx} ${e.actor} ${e.tool} ${e.summary}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });
      const fleetCntEl = $('fleetSearchCnt');
      if (fleetCntEl) {
        const showCnt = Boolean(q || state.fleetKind !== 'all');
        fleetCntEl.style.display = showCnt ? 'inline-flex' : 'none';
        if (showCnt) fleetCntEl.textContent = `${filteredEvents.length}/${events.length}`;
      }
      const selEv = filteredEvents.find((e) => e.idx === state.fleetSelectedEvIdx) || filteredEvents[0] || null;
      const kindBadge = (k) => {
        if (k === 'delegation') return `<span class="badge" style="color:var(--purple);background:var(--purple-bg)">${tr('委派', 'Delegate')}</span>`;
        if (k === 'message') return `<span class="badge badge-model">${tr('消息', 'Msg')}</span>`;
        return `<span class="badge badge-tool">${tr('后台任务', 'Task')}</span>`;
      };

      const fleetWideNow = document.documentElement.classList.contains('layout-wide');
      const fleetInspectorCardHtml = `
        <div class="card" id="fleetInspectorCard">
          <div class="card-hdr">
            <span class="card-title">${tr('事件检查', 'Event Inspector')}</span>
            <span class="card-sub">${tr('显示', 'Showing')} ${filteredEvents.length}/${events.length}</span>
          </div>
          <div class="inspector-split">
            <div class="row-list" style="max-height:240px;overflow-y:auto">
              ${filteredEvents.length ? filteredEvents.map((e) => `
                <div class="list-item clickable" data-fev="${e.idx}" style="${selEv && selEv.idx === e.idx ? 'border-color:var(--cyan);background:var(--bg-selected-ev)' : ''}">
                  <div class="list-top">
                    <span class="step-idx">#${e.idx}</span>
                    ${kindBadge(e.kind)}
                    <span class="list-name" style="font-size:11px">${esc(e.actor)}</span>
                    <span class="step-time">${fmtTime(e.created_ts)}</span>
                  </div>
                  <div class="step-summary" style="font-size:11px">${esc(e.summary)}</div>
                </div>`).join('') : `<div style="font-size:11px;color:var(--text-dim);text-align:center;padding:16px">这个编队还没有跨 Agent 事件</div>`}
            </div>
            <div class="substep-pre" style="min-height:110px">${selEv ? esc(`#${selEv.idx} [${selEv.tool}] ${selEv.actor} (${fmtTime(selEv.created_ts)})\n\n${selEv.summary}`) : '选择时间线节点或事件，查看完整记录。'}</div>
          </div>
        </div>
      `;

      const prevFleetLeft = elFleetBody.querySelector('.fleet-col-left');
      const prevFleetRight = elFleetBody.querySelector('.fleet-col-right');
      const prevEvList = elFleetBody.querySelector('#fleetInspectorCard .row-list');
      const prevFleetAnchor = anchorSpec ? findByData(elFleetBody, anchorSpec.attr, anchorSpec.val) : null;
      const fleetLeftSnap = capturePaneScroll(prevFleetLeft, prevFleetAnchor);
      const fleetRightSnap = capturePaneScroll(prevFleetRight, prevFleetAnchor);
      const fleetEvSnap = capturePaneScroll(prevEvList, prevFleetAnchor);

      elFleetBody.classList.add('has-cockpit');
      elFleetBody.innerHTML = `
        <div class="fleet-hero">
          <div class="fleet-hero-top">
            <div>
              <div class="fleet-kicker">${tr('AGENT 网络 / 时间线', 'AGENT NETWORK / TIMELINE')}</div>
              <div class="fleet-h1">◈ ${tr('多 Agent 编队', 'Multi-Agent Fleet')}</div>
              <div class="fleet-sub">${tr('在同一时间线上观察 Agent 通讯、活跃泳道与委派工作。', 'Inspect agent topology, active lanes, and delegated tasks on one timeline.')}</div>
            </div>
          </div>
          <div class="fleet-nums">
            <div class="fh-cell"><div class="k">Agent</div><div class="v">${membersCount}</div></div>
            <div class="fh-cell"><div class="k">${tr('运行中', 'Running')}</div><div class="v" style="color:var(--green)">${runningMembers}</div></div>
            <div class="fh-cell"><div class="k">${tr('工作项', 'Tasks')}</div><div class="v" style="color:var(--cyan)">${workItemsCnt}</div></div>
            <div class="fh-cell"><div class="k">${tr('消息', 'Msgs')}</div><div class="v" style="color:var(--purple)">${msgDelegCnt}</div></div>
          </div>
        </div>

        <div class="fleet-split">
          <div class="fleet-col-left">
            <div class="card">
              <div class="card-hdr">
                <span class="card-title">${tr('Agent 网络', 'Agent Network')}</span>
                <span class="card-sub">${membersCount} ${tr('个 Agent · 上下文', 'agents · ctx')} ${fmtNum(curCtx.active_context_tokens || 0)}</span>
              </div>
              <div class="legend" style="font-size:10px">
                <span class="legend-item"><span class="dot" style="background:#38bdf8"></span>${tr('工具', 'Tools')}</span>
                <span class="legend-item"><span class="dot" style="background:#4ade80"></span>${tr('回复', 'Reply')}</span>
                <span class="legend-item"><span class="dot" style="background:#a78bfa"></span>${tr('思考', 'Think')}</span>
                <span class="legend-item"><span class="dot" style="background:#facc15"></span>${tr('用户', 'User')}</span>
                <span class="legend-item"><span class="dot" style="background:#f97316"></span>${tr('系统', 'Sys')}</span>
              </div>
              <div class="agent-net-canvas">
                ${fleet.parent ? renderNodeCard(fleet.parent, false, '父') : ''}
                ${renderNodeCard(selfNode, true, '主')}
                ${children.map((ch, idx) => renderNodeCard(ch, false, `子${idx + 1}`)).join('')}
                ${!fleet.parent && !children.length ? `<div style="font-size:11px;color:var(--text-dim);text-align:center">还没有子 Agent — 当 Agent 通过 subagent 工具委派任务时，协作网络会在这里展开</div>` : ''}
              </div>
            </div>

            <div class="card">
              <div class="card-hdr">
                <span class="card-title">${tr('跨 Agent 协作', 'Cross-Agent Collaboration')}</span>
                <span class="card-sub">${events.length} ${tr('条记录', 'events')} · ${membersCount} ${tr('条泳道', 'lanes')}</span>
              </div>
              <div class="row-list">
                <div class="lane-row">
                  <div class="lane-avatar">主</div>
                  <div style="min-width:0;flex:1">
                    <div class="list-name" style="font-size:11.5px">${esc(cur.title)}</div>
                    <div style="font-family:var(--mono);font-size:10px;color:var(--text-dim)">${esc(curCtx.model || '当前模型')} · ${fmtNum(curCtx.cumulative_tokens || 0)} · ${fmtCost(curCtx.estimated_cost_usd)}</div>
                    <div style="font-family:var(--mono);font-size:10px;color:var(--text-muted)">${workItemsCnt} 个任务 · ${events.length} 个事件</div>
                  </div>
                </div>
                ${children.map((ch) => `
                  <div class="lane-row clickable" data-fleet-cid="${esc(ch.conversation_id)}" style="cursor:pointer">
                    <div class="lane-avatar" style="color:var(--purple);border-color:rgba(168,85,247,0.45);background:var(--purple-bg)">子</div>
                    <div style="min-width:0;flex:1">
                      <div class="list-name" style="font-size:11.5px">${esc(ch.title)}</div>
                      <div style="font-family:var(--mono);font-size:10px;color:var(--text-dim)">${esc(ch.model || '')} · #${ch.step_count} 步 · 窗口 ${fmtNum(ch.active_context_tokens)}</div>
                    </div>
                  </div>`).join('')}
              </div>
            </div>

            <div class="card">
              <div class="card-hdr">
                <span class="card-title">${tr('协作任务', 'Shared Tasks')}</span>
                <span class="card-sub">${filteredTasks.length}/${tasks.length} ${tr('个工作项', 'items')}</span>
              </div>
              <div style="display:flex;flex-wrap:wrap;gap:4px">
                ${[['all', tr('全部', 'All')], ['in_progress', tr('进行中', 'Active')], ['pending', tr('待处理', 'Pending')], ['done', tr('已完成', 'Done')]].map(([k, lbl]) => `
                  <button class="chip ${state.fleetTaskFilter === k ? 'active' : ''}" data-ftask="${k}">${lbl}</button>
                `).join('')}
              </div>
              <div class="row-list">
                ${filteredTasks.length ? filteredTasks.map((t) => {
                  const [slbl, scls] = taskStatusLabel[t.status] || [t.status, 'badge-system'];
                  return `<div class="list-item"><div class="list-top"><span class="badge ${scls}">${slbl}</span><span class="list-name" style="font-size:11.5px">${esc(t.title)}</span><span class="badge-meta">${esc(t.owner)}</span></div></div>`;
                }).join('') : `<div style="font-size:11px;color:var(--text-dim);text-align:center;padding:10px">暂无工作项 — 团队任务与步骤清单会在这里出现</div>`}
              </div>
            </div>

            <div class="fleet-narrow-slot" id="fleetNarrowSlot">${fleetWideNow ? '' : fleetInspectorCardHtml}</div>
          </div>

          <div class="fleet-col-right">
            <div class="fleet-right-inner" id="fleetRightInner">${fleetWideNow ? fleetInspectorCardHtml : ''}</div>
          </div>
        </div>
      `;

      const nextFleetLeft = elFleetBody.querySelector('.fleet-col-left');
      const nextFleetRight = elFleetBody.querySelector('.fleet-col-right');
      const nextEvList = elFleetBody.querySelector('#fleetInspectorCard .row-list');
      const nextFleetAnchor = anchorSpec ? findByData(elFleetBody, anchorSpec.attr, anchorSpec.val) : null;
      restorePaneScroll(nextFleetLeft, fleetLeftSnap, nextFleetAnchor);
      restorePaneScroll(nextFleetRight, fleetRightSnap, nextFleetAnchor);
      restorePaneScroll(nextEvList, fleetEvSnap, nextFleetAnchor);

      elFleetBody.querySelectorAll('[data-fleet-cid]').forEach((el) => {
        el.addEventListener('click', () => openConversationInHost(el.dataset.fleetCid));
      });
      elFleetBody.querySelectorAll('[data-ftask]').forEach((btn) => {
        btn.addEventListener('click', () => {
          state.fleetTaskFilter = btn.dataset.ftask;
          renderFleet(state.lastData, true, { attr: 'data-ftask', val: btn.dataset.ftask });
        });
      });
      elFleetBody.querySelectorAll('[data-fev]').forEach((el) => {
        el.addEventListener('click', () => {
          state.fleetSelectedEvIdx = Number(el.dataset.fev);
          renderFleet(state.lastData, true, { attr: 'data-fev', val: el.dataset.fev });
        });
      });
    }
