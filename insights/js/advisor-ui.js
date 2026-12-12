/**
 * AGY Context — Global Savings Advisor, Session Context ROI Audit & Fleet Ledger UI.
 * All cards default to calm collapsed/compact states so the cockpit stays uncluttered.
 */

function renderGlobalAdvisorCard(analytics) {
  const adv = analytics?.advisor;
  if (!adv || !adv.ok) return '';
  const hasFindings = (adv.recommendations || []).length > 0 || adv.avoidable_cost_usd > 0;
  const gradeCol = adv.grade === 'A' ? 'var(--green)' : adv.grade === 'B' ? 'var(--cyan)' : adv.grade === 'C' ? 'var(--amber)' : 'var(--red)';

  const openBody = appState.advisorOpen
    ? `<div style="display:flex;flex-direction:column;gap:10px;padding-top:8px;border-top:1px solid var(--border)">
        ${
          (adv.recommendations || []).length
            ? `<div style="display:flex;flex-direction:column;gap:6px">${adv.recommendations
                .map(
                  (rec) => `
              <div class="cdrop-row" style="border-left-color:${rec.severity === 'high' ? 'var(--red)' : rec.severity === 'medium' ? 'var(--amber)' : 'var(--cyan)'}">
                <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
                  <span class="tpill ${rec.severity === 'high' ? 'fail' : ''}">${rec.severity.toUpperCase()}</span>
                  <strong style="font-size:12px">${escHtmlApp(trApp(rec.title, rec.title_en))}</strong>
                  ${rec.impact_usd > 0 ? `<span class="mono" style="color:var(--amber);font-size:11px">~${fmtCostApp(rec.impact_usd)}</span>` : ''}
                  ${rec.target_session_id ? `<button class="btn" data-open-session="${escHtmlApp(rec.target_session_id)}" style="margin-left:auto;padding:2px 8px;font-size:10.5px">${trApp('查看会话 ↗', 'Inspect ↗')}</button>` : ''}
                </div>
                <div class="muted" style="font-size:11.5px">${escHtmlApp(trApp(rec.detail, rec.detail_en))}</div>
                <div style="font-size:11px;color:var(--cyan)">💡 ${escHtmlApp(trApp(rec.action, rec.action_en))}</div>
              </div>`,
                )
                .join('')}</div>`
            : `<div style="color:var(--green);font-size:12px">✓ ${trApp('当前周期上下文与缓存效率非常健康，未发现明显浪费。', 'Excellent context & cache hygiene in this period.')}</div>`
        }
        ${
          (adv.hot_files || []).length
            ? `<div style="display:flex;flex-direction:column;gap:5px">
                <div class="dim" style="font-size:11px;font-weight:600">${trApp('跨会话高频重复读取文件（建议分段读或写摘要规则）', 'Hot Repeatedly-Read Files Across Sessions')}</div>
                <div style="display:flex;flex-wrap:wrap;gap:6px">${adv.hot_files
                  .slice(0, 6)
                  .map(
                    (f) => `<span class="ws-tag" style="cursor:pointer" data-open-session="${escHtmlApp(f.last_session_id || '')}">${escHtmlApp(f.basename)} <strong style="color:var(--amber)">×${f.reads}</strong></span>`,
                  )
                  .join('')}</div>
              </div>`
            : ''
        }
        ${
          adv.rule_snippet
            ? `<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;padding:8px 10px;border-radius:7px;background:var(--bg-sub);border:1px solid var(--border)">
                <span class="muted" style="font-size:11px">${trApp('可一键复制定制防膨胀规则贴入项目 AGENTS.md / .gemini 规则文件', 'Copy tailored anti-bloat rules into your workspace AGENTS.md')}</span>
                <button class="btn ${appState.ruleCopied ? 'active' : ''}" id="btnCopyAdvisorRules" style="padding:3px 10px;font-size:11px">${appState.ruleCopied ? trApp('✓ 已复制优化规则', '✓ Copied Rules') : trApp('复制 AGENTS.md 优化规则', 'Copy AGENTS.md Rules')}</button>
              </div>`
            : ''
        }
      </div>`
    : '';

  return `
    <section class="card" id="globalAdvisorCard">
      <div class="card-hdr" id="btnToggleAdvisor" style="cursor:pointer;user-select:none;margin-bottom:0">
        <span style="display:inline-flex;align-items:center;gap:8px;flex-wrap:wrap">
          <span class="dim">${appState.advisorOpen ? '▾' : '▸'}</span>
          <span>${trApp('Antigravity 省钱与提效顾问', 'Antigravity Savings & Workflow Advisor')}</span>
          <span class="ws-tag" style="color:${gradeCol};border-color:${gradeCol};font-weight:700">${trApp('效率评级', 'Grade')} ${escHtmlApp(adv.grade)}</span>
          ${adv.avoidable_cost_usd > 0 ? `<span class="tpill retry">${trApp('估算可挽回', 'Est. Avoidable')} ${fmtCostApp(adv.avoidable_cost_usd)}</span>` : `<span class="tpill" style="color:var(--green)">✓ ${trApp('损耗极低', 'Low Waste')}</span>`}
        </span>
        <span class="card-sub">${hasFindings ? `${(adv.recommendations || []).length} ${trApp('条可执行建议 · 点击展开', 'actionable tips · Click to expand')}` : trApp('点击查看周期诊断', 'Click to view')}</span>
      </div>
      ${openBody}
    </section>`;
}

function renderSessionRoiCard(data) {
  const roi = data?.context?.roi;
  if (!roi || !roi.summary) return '';
  const sum = roi.summary;
  const gradeCol = sum.efficiency_grade === 'A' ? 'var(--green)' : sum.efficiency_grade === 'B' ? 'var(--cyan)' : sum.efficiency_grade === 'C' ? 'var(--amber)' : 'var(--red)';

  const bodyHtml = appState.roiOpen
    ? `<div style="display:flex;flex-direction:column;gap:10px;padding-top:8px;border-top:1px solid var(--border)">
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:8px">
          <div style="padding:8px 10px;border-radius:7px;background:var(--bg-sub);border:1px solid var(--border)"><div class="dim" style="font-size:10.5px">${trApp('基线提示词 / 规则', 'Baseline / Rules')}</div><div class="mono" style="font-size:14px;font-weight:700">${fmtTokApp(sum.baseline_tokens)} <span class="muted" style="font-size:11px">(${sum.baseline_pct}%)</span></div></div>
          <div style="padding:8px 10px;border-radius:7px;background:var(--bg-sub);border:1px solid var(--border)"><div class="dim" style="font-size:10.5px">${trApp('已启用 MCP Schema', 'MCP Schemas')}</div><div class="mono" style="font-size:14px;font-weight:700">${fmtTokApp(sum.mcp_schema_tokens)} <span class="muted" style="font-size:11px">(${sum.idle_mcp_count}/${sum.total_mcp_count} ${trApp('闲置', 'idle')})</span></div></div>
          <div style="padding:8px 10px;border-radius:7px;background:var(--bg-sub);border:1px solid var(--border)"><div class="dim" style="font-size:10.5px">${trApp('可清理上下文冗余', 'Idle Overhead')}</div><div class="mono" style="font-size:14px;font-weight:700;color:${sum.idle_overhead_tokens > 10000 ? 'var(--amber)' : 'var(--green)'}">≈${fmtTokApp(sum.idle_overhead_tokens)}</div></div>
        </div>
        ${
          (roi.black_holes || []).length
            ? `<div style="display:flex;flex-direction:column;gap:6px">${roi.black_holes
                .map(
                  (bh) => `
              <div class="cdrop-row">
                <div style="display:flex;align-items:center;gap:7px;flex-wrap:wrap" class="mono">
                  <span class="tpill ${bh.severity === 'high' ? 'fail' : 'retry'}">${bh.severity.toUpperCase()}</span>
                  <strong style="font-size:12px">${escHtmlApp(trApp(bh.title, bh.title_en))}</strong>
                </div>
                <div class="muted" style="font-size:11.5px">${escHtmlApp(trApp(bh.detail, bh.detail_en))}</div>
                <div style="font-size:11px;color:var(--cyan)">💡 ${escHtmlApp(trApp(bh.suggestion, bh.suggestion_en))}</div>
              </div>`,
                )
                .join('')}</div>`
            : `<div style="color:var(--green);font-size:11.5px">✓ ${trApp('未检测到明显上下文黑洞', 'No significant context black holes detected')}</div>`
        }
        ${
          (roi.mcp_servers || []).length
            ? `<div style="display:flex;flex-wrap:wrap;gap:6px">${roi.mcp_servers
                .map(
                  (m) => `<span class="ws-tag">${escHtmlApp(m.name)} · ${m.tool_count} tools · ≈${fmtTokApp(m.schema_tokens)} · <strong style="color:${m.calls > 0 ? 'var(--green)' : 'var(--amber)'}">${m.calls > 0 ? `${m.calls}×` : trApp('0调用', '0 calls')}</strong></span>`,
                )
                .join('')}</div>`
            : ''
        }
      </div>`
    : '';

  return `
    <div class="card" style="grid-column:1/-1" id="appRoiCard">
      <div class="card-hdr" id="btnAppToggleRoi" style="cursor:pointer;user-select:none;margin-bottom:0">
        <span style="display:inline-flex;align-items:center;gap:8px;flex-wrap:wrap">
          <span class="dim">${appState.roiOpen ? '▾' : '▸'}</span>
          <span>${trApp('Skill / MCP 上下文黑洞 ROI 审计', 'Skill / MCP Context ROI Audit')}</span>
          <span class="ws-tag" style="color:${gradeCol};border-color:${gradeCol};font-weight:700">${escHtmlApp(sum.efficiency_grade)}</span>
          ${sum.idle_overhead_tokens > 0 ? `<span class="tpill retry">${trApp('闲置冗余', 'Overhead')} ≈${fmtTokApp(sum.idle_overhead_tokens)}</span>` : ''}
        </span>
        <span class="card-sub">MCP ${sum.idle_mcp_count}/${sum.total_mcp_count} ${trApp('闲置 · 点击展开', 'idle · Click to expand')}</span>
      </div>
      ${bodyHtml}
    </div>`;
}

function renderFleetLedgerCardApp(data) {
  const ledger = data?.fleet?.ledger;
  if (!ledger || !ledger.totals || !ledger.tree) return '';
  const lt = ledger.totals;

  const renderNode = (node) => {
    const indent = Math.min(3, node.depth || 0) * 18;
    return `
      <div class="agent-node" style="margin-left:${indent}px;border-color:${node.on_critical_path ? 'var(--amber)' : node.is_current ? 'var(--cyan)' : 'var(--purple)'};${node.is_current ? '' : 'cursor:pointer'}" ${node.is_current ? '' : `data-open-session="${escHtmlApp(node.conversation_id)}"`}>
        <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
          <span class="ws-tag">${node.depth === 0 ? trApp('根会话', 'Root') : `L${node.depth}`}</span>
          <strong>${node.is_running ? '<span style="color:var(--green)">● </span>' : ''}${escHtmlApp(node.title)}</strong>
          ${node.on_critical_path && lt.agent_count > 1 ? `<span class="tpill retry">${trApp('关键路径', 'Critical Path')}</span>` : ''}
          <span class="mono" style="margin-left:auto;font-weight:700">${fmtCostApp(node.estimated_cost_usd)} <span class="muted">(${node.share_cost_pct || 0}%)</span></span>
        </div>
        <div class="mono muted" style="font-size:11px;display:flex;gap:12px;flex-wrap:wrap">
          <span>${fmtTokApp(node.cumulative_tokens)} tok</span>
          <span>${fmtDurApp(node.duration_sec)}</span>
          <span>#${node.step_count} ${trApp('步', 'steps')}</span>
          ${node.cache_hit_rate > 0 ? `<span style="color:var(--green)">${trApp('缓存', 'Hit')} ${fmtPctApp(node.cache_hit_rate)}</span>` : ''}
        </div>
      </div>
      ${(node.children || []).map(renderNode).join('')}`;
  };

  return `
    <div class="card" style="grid-column:1/-1">
      <div class="card-hdr">
        <span>${trApp('编队总账树 & 关键路径分析', 'Fleet Total-Cost Ledger Tree & Critical Path')}</span>
        <span class="card-sub">${lt.agent_count} ${trApp('节点', 'nodes')} · ${trApp('总费', 'Spend')} ${fmtCostApp(lt.total_cost_usd)} · ${trApp('缓存省钱', 'Saved')} ${fmtCostApp(lt.total_cache_savings_usd)} · ${trApp('并行提速', 'Speedup')} ${lt.parallel_speedup}×</span>
      </div>
      <div style="display:flex;flex-direction:column;gap:6px">${renderNode(ledger.tree)}</div>
    </div>`;
}

function bindAdvisorAndRoiEvents() {
  document.getElementById('btnToggleAdvisor')?.addEventListener('click', () => {
    appState.advisorOpen = !appState.advisorOpen;
    renderApp({ attr: 'id', val: 'globalAdvisorCard' });
  });
  document.getElementById('btnAppToggleRoi')?.addEventListener('click', () => {
    appState.roiOpen = !appState.roiOpen;
    renderApp({ attr: 'id', val: 'appRoiCard' });
  });
  document.getElementById('btnCopyAdvisorRules')?.addEventListener('click', (ev) => {
    ev.stopPropagation();
    const txt = appState.analytics?.advisor?.rule_snippet || '';
    if (txt && navigator.clipboard) {
      navigator.clipboard
        .writeText(txt)
        .then(() => {
          appState.ruleCopied = true;
          renderApp();
          setTimeout(() => {
            appState.ruleCopied = false;
            renderApp();
          }, 1600);
        })
        .catch(() => {});
    }
  });
}
