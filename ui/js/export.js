    // ---------- SESSION REPORT EXPORT (Markdown / JSON + Privacy Redaction) ----------
    function redactSensitiveText(input) {
      let s = String(input ?? '');
      // Mask macOS/Linux/Windows home directory usernames
      s = s.replace(/\/Users\/[^/\s"'`]+/g, '/Users/<user>');
      s = s.replace(/\/home\/[^/\s"'`]+/g, '/home/<user>');
      s = s.replace(/[A-Za-z]:\\Users\\[^\\\s"'`]+/g, 'C:\\Users\\<user>');
      s = s.replace(/[A-Za-z]:\/Users\/[^/\s"'`]+/g, 'C:/Users/<user>');
      // Mask common API keys / tokens / bearer headers / env secrets / emails
      s = s.replace(/\b(Bearer\s+)[A-Za-z0-9._~+/=-]{12,}/gi, '$1<redacted>');
      s = s.replace(/\b((?:api[_-]?key|access[_-]?token|auth[_-]?token|secret[_-]?key|password)\s*[=:]\s*["']?)[^\s"'&;,]{8,}/gi, '$1<redacted>');
      s = s.replace(/\b(sk-[A-Za-z0-9_-]{12,}|AIza[0-9A-Za-z_-]{20,}|gh[pousr]_[A-Za-z0-9_]{16,}|xox[baprs]-[A-Za-z0-9-]{12,}|AKIA[0-9A-Z]{16})\b/g, '<redacted-key>');
      s = s.replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, '<redacted-email>');
      return s;
    }

    function buildSessionMarkdown(data, { redact = true } = {}) {
      if (!data?.active || !data.session) return '# AGY Context 会话复盘报告\n\n暂无活动会话数据。';
      const clean = (v) => (redact ? redactSensitiveText(v) : String(v ?? ''));
      const sess = data.session;
      const stats = data.stats || {};
      const ctx = data.context || {};
      const tsum = ctx.timing_summary || {};
      const cmds = data.commands || { total: 0, succeeded: 0, failed: 0, items: [] };
      const files = data.files || { unique_files: 0, totals: {}, items: [] };
      const turns = data.user_turns || [];
      const drops = ctx.cache_drop_events || [];
      const diags = data.diagnostics?.items || [];

      const lines = [];
      lines.push(`# AGY Context 会话复盘报告`);
      lines.push('');
      lines.push(`- **会话标题**：${clean(sess.title)}`);
      lines.push(`- **会话 ID**：\`${sess.conversation_id}\``);
      lines.push(`- **状态 / 模型**：${sess.is_running ? '运行中' : '已结束'} · \`${ctx.model || '未识别'}\``);
      lines.push(`- **导出时间**：${new Date().toLocaleString()}${redact ? '（已启用隐私脱敏）' : ''}`);
      lines.push('');

      lines.push('## 核心指标总览');
      lines.push('');
      lines.push('| 指标 | 数值 |');
      lines.push('| --- | --- |');
      lines.push(`| 总步骤 / 用户轮次 | ${stats.total_steps || 0} 步 / ${turns.length} 轮 |`);
      lines.push(`| 当前上下文窗口 | ${ctx.usage_pct || 0}% (${fmtNum(ctx.active_context_tokens || 0)} / ${fmtNum(ctx.target_limit || 512000)}) |`);
      lines.push(`| 累计 Token / 输出 | ${fmtNum(ctx.cumulative_tokens || 0)} / ${fmtNum(ctx.total_output_tokens || 0)} |`);
      lines.push(`| 缓存命中率（最新 / 平均） | ${fmtPct(ctx.latest_cache_hit_rate)} / ${fmtPct(ctx.avg_cache_hit_rate)} |`);
      lines.push(`| 缓存跌落 / 自动压缩 | ${ctx.cache_drop_count || 0} 次 / ${ctx.compaction_count || 0} 次 |`);
      lines.push(`| 吐字速度（均值 / 峰值） | ${ctx.avg_tps || 0} / ${ctx.peak_tps || 0} tok/s |`);
      const health = data.health || null;
      if (health) {
        lines.push(`| 会话健康度体检 | ${health.score}/100 (${health.grade} · ${health.label}) |`);
      }
      lines.push(`| 估算参考费用 | ${fmtCost(ctx.estimated_cost_usd)}${ctx.estimated_cache_savings_usd > 0 ? `（缓存已省 ${fmtCost(ctx.estimated_cache_savings_usd)} / ${ctx.cache_savings_pct || 0}%）` : ''} |`);
      lines.push(`| 耗时拆解（等待 / 生成 / 工具 / 重试） | ${fmtDuration(tsum.wait_s)} / ${fmtDuration(tsum.gen_s)} / ${fmtDuration(tsum.tool_s)} / ${fmtDuration(tsum.retry_s)} |`);
      lines.push(`| 失败重试 / 终端命令 / 涉及文件 | ${stats.failure_count || 0} 次 / ${cmds.total || 0} 条 / ${files.unique_files || 0} 个 |`);
      lines.push('');

      if (diags.length) {
        lines.push('## 智能诊断告警');
        lines.push('');
        for (const d of diags) {
          lines.push(`- **[${d.level}]** ${clean(d.title)}${d.suggestion ? ` — ${clean(d.suggestion)}` : ''}`);
        }
        lines.push('');
      }

      if (drops.length) {
        lines.push('## 缓存跌落归因');
        lines.push('');
        for (const ev of drops.slice(0, 12)) {
          lines.push(`- **#${ev.step_index}（第 ${ev.turn_num || 1} 轮）· ${ev.cause_label}**：${fmtPct(ev.prev_hit_rate)} → ${fmtPct(ev.hit_rate)}（失效 ≈${fmtNum(ev.lost_cache_tokens)} tok）— ${clean(ev.cause_detail)}`);
        }
        lines.push('');
      }

      if (turns.length) {
        lines.push('## 轮次耗时摘要（最近 20 轮）');
        lines.push('');
        lines.push('| 轮次 | 触发摘要 | 耗时 | 缓存命中 | 重试 |');
        lines.push('| --- | --- | --- | --- | --- |');
        for (const ut of turns.slice(-20)) {
          const trig = clean(ut.trigger || '—').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ').slice(0, 64);
          lines.push(`| #${ut.turn_num} | ${trig} | ${fmtPreciseDur(ut.total_s)} | ${fmtPct(ut.cache_hit_rate)} | ${ut.retry_count || 0} |`);
        }
        lines.push('');
      }

      const fileItems = (files.items || []).slice(0, 25);
      if (fileItems.length) {
        lines.push('## 涉及文件清单（Top 25）');
        lines.push('');
        for (const f of fileItems) {
          const ops = [
            f.edit ? `改${f.edit}` : '',
            f.write ? `写${f.write}` : '',
            f.read ? `读${f.read}` : '',
            f.search ? `搜${f.search}` : '',
          ].filter(Boolean).join('/');
          const diff = (f.added_lines || f.removed_lines) ? ` (+${f.added_lines}/-${f.removed_lines})` : '';
          lines.push(`- \`${clean(f.short_path || f.path)}\` · ${ops}${diff} · 最近 #${f.last_idx}`);
        }
        lines.push('');
      }

      const cmdItems = (cmds.items || []).slice(0, 20);
      if (cmdItems.length) {
        lines.push('## 最近执行命令（Top 20）');
        lines.push('');
        for (const c of cmdItems) {
          const exitStr = c.exit_code === null || c.exit_code === undefined ? '' : ` (exit ${c.exit_code})`;
          const cmdOne = clean(c.command || '').replace(/\r?\n/g, ' ').slice(0, 120);
          lines.push(`- **#${c.idx}** \`${c.program}\`${exitStr} · ${fmtDuration(c.duration_s)} — \`${cmdOne}\``);
        }
        lines.push('');
      }

      return lines.join('\n');
    }

    function buildStandaloneHtmlReport(data, { redact = true } = {}) {
      const clean = (v) => esc(redact ? redactSensitiveText(v) : String(v ?? ''));
      const sess = data?.session || {};
      const stats = data?.stats || {};
      const ctx = data?.context || {};
      const health = data?.health || null;
      const turns = ctx.turns || [];
      const uTurns = data?.user_turns || [];
      const drops = ctx.cache_drop_events || [];
      const files = (data?.files?.items || []).slice(0, 20);
      const cmds = (data?.commands?.items || []).slice(0, 20);

      // Build inline SVG context growth curve
      const maxTok = Math.max(10_000, ...turns.map((t) => Number(t.total || 0)));
      const W = 760, H = 170, padL = 48, padR = 14, padT = 12, padB = 24;
      const cw = W - padL - padR, ch = H - padT - padB;
      const pts = turns.map((t, i) => {
        const x = padL + (turns.length > 1 ? (i / (turns.length - 1)) * cw : cw / 2);
        const y = padT + ch - (Number(t.total || 0) / maxTok) * ch;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      });
      const areaPts = pts.length ? `${padL},${padT + ch} ${pts.join(' ')} ${(padL + cw).toFixed(1)},${padT + ch}` : '';
      const svgChart = turns.length >= 2 ? `
        <svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block">
          <defs><linearGradient id="gArea" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#38bdf8" stop-opacity="0.38"/><stop offset="100%" stop-color="#38bdf8" stop-opacity="0.02"/></linearGradient></defs>
          <line x1="${padL}" y1="${padT}" x2="${W - padR}" y2="${padT}" stroke="currentColor" stroke-opacity="0.12" stroke-dasharray="3 3"/>
          <line x1="${padL}" y1="${padT + ch / 2}" x2="${W - padR}" y2="${padT + ch / 2}" stroke="currentColor" stroke-opacity="0.12" stroke-dasharray="3 3"/>
          <line x1="${padL}" y1="${padT + ch}" x2="${W - padR}" y2="${padT + ch}" stroke="currentColor" stroke-opacity="0.22"/>
          <polygon points="${areaPts}" fill="url(#gArea)"/>
          <polyline points="${pts.join(' ')}" fill="none" stroke="#38bdf8" stroke-width="2.2"/>
          <text x="${padL - 6}" y="${padT + 4}" text-anchor="end" font-size="10" fill="currentColor" opacity="0.55">${fmtNum(maxTok)}</text>
          <text x="${padL - 6}" y="${padT + ch / 2 + 3}" text-anchor="end" font-size="10" fill="currentColor" opacity="0.55">${fmtNum(maxTok / 2)}</text>
          <text x="${padL - 6}" y="${padT + ch}" text-anchor="end" font-size="10" fill="currentColor" opacity="0.55">0</text>
          <text x="${padL}" y="${H - 6}" font-size="10" fill="currentColor" opacity="0.55">#${turns[0].step_index}</text>
          <text x="${W - padR}" y="${H - 6}" text-anchor="end" font-size="10" fill="currentColor" opacity="0.55">#${turns[turns.length - 1].step_index}</text>
        </svg>` : '<div style="opacity:.6;font-size:12px">暂无多轮上下文曲线数据</div>';

      return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>AGY Context Report · ${clean(sess.title || 'Session')}</title>
<style>
  :root{--rbg:#0b101b;--card:#131b2b;--sub:#0f1624;--fg:#e2e8f0;--muted:#94a3b8;--line:rgba(148,163,184,.16);--cyan:#38bdf8;--green:#4ade80;--red:#f87171;--amber:#facc15;--mono:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;}
  :root[data-theme="light"]{--rbg:#f2f4f7;--card:#ffffff;--sub:#f7f8fb;--fg:#1f2937;--muted:#526071;--line:rgba(15,23,42,.09);--cyan:#0369a1;--green:#166534;--red:#b91c1c;--amber:#a16207;}
  *{box-sizing:border-box;margin:0;padding:0}
  body{background:var(--rbg);color:var(--fg);font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC",sans-serif;line-height:1.5;padding:24px 16px 48px}
  .wrap{max-width:960px;margin:0 auto;display:flex;flex-direction:column;gap:14px}
  .hdr{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;background:var(--card);border:1px solid var(--line);border-radius:12px;padding:16px 20px}
  .btn{background:var(--sub);color:var(--fg);border:1px solid var(--line);border-radius:7px;padding:5px 11px;font-size:12px;cursor:pointer}
  .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px}
  .kpi{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:12px 14px;display:flex;flex-direction:column;gap:4px}
  .kpi .k{font-size:11px;color:var(--muted)}.kpi .v{font-family:var(--mono);font-size:18px;font-weight:700}.kpi .s{font-size:11px;color:var(--muted)}
  .card{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:14px 18px;display:flex;flex-direction:column;gap:10px}
  .chdr{display:flex;justify-content:space-between;align-items:center;font-weight:700;font-size:13px}
  .mono{font-family:var(--mono)}
  .pill{display:inline-block;padding:2px 8px;border-radius:999px;font-size:11px;font-family:var(--mono);font-weight:700;background:rgba(56,189,248,.14);color:var(--cyan)}
  .pill.ok{background:rgba(34,197,94,.14);color:var(--green)}.pill.bad{background:rgba(239,68,68,.14);color:var(--red)}
  table{width:100%;border-collapse:collapse;font-size:12px}
  th,td{text-align:left;padding:7px 8px;border-bottom:1px solid var(--line)}
  th{font-size:11px;color:var(--muted);font-weight:600}
  .item{background:var(--sub);border:1px solid var(--line);border-radius:8px;padding:8px 10px;font-size:12px}
  .foot{text-align:center;font-size:11px;color:var(--muted);margin-top:8px}
</style>
</head>
<body>
<div class="wrap">
  <header class="hdr">
    <div>
      <div style="font-size:11px;color:var(--cyan);font-weight:700;letter-spacing:.05em">AGY CONTEXT · INTERACTIVE SESSION REPORT</div>
      <h1 style="font-size:18px;margin:4px 0">${clean(sess.title || 'Session')}</h1>
      <div class="mono" style="font-size:11px;color:var(--muted)">ID: ${clean(sess.conversation_id || '')} · Model: ${clean(ctx.model || '—')} · ${new Date().toLocaleString()}${redact ? ' · Redacted' : ''}</div>
    </div>
    <div style="display:flex;align-items:center;gap:8px">
      ${health ? `<span class="pill ${health.score >= 72 ? 'ok' : 'bad'}">Health ${health.score}/100 (${health.grade})</span>` : ''}
      <button class="btn" onclick="document.documentElement.dataset.theme=document.documentElement.dataset.theme==='light'?'dark':'light'">◐ 切换主题</button>
    </div>
  </header>

  <section class="grid">
    <div class="kpi"><span class="k">当前上下文窗口</span><span class="v" style="color:var(--cyan)">${ctx.usage_pct || 0}%</span><span class="s">${fmtNum(ctx.active_context_tokens || 0)} / ${fmtNum(ctx.target_limit || 512000)}</span></div>
    <div class="kpi"><span class="k">累计 Token</span><span class="v">${fmtNum(ctx.cumulative_tokens || 0)}</span><span class="s">输出 ${fmtNum(ctx.total_output_tokens || 0)}</span></div>
    <div class="kpi"><span class="k">缓存命中率</span><span class="v" style="color:var(--green)">${fmtPct(ctx.avg_cache_hit_rate)}</span><span class="s">跌落 ${ctx.cache_drop_count || 0} 次 · 压缩 ${ctx.compaction_count || 0} 次</span></div>
    <div class="kpi"><span class="k">估算费用 / 缓存已省</span><span class="v">${fmtCost(ctx.estimated_cost_usd)}</span><span class="s" style="color:var(--green)">已省 ${fmtCost(ctx.estimated_cache_savings_usd || 0)} (${ctx.cache_savings_pct || 0}%)</span></div>
    <div class="kpi"><span class="k">吐字速度 / 重试</span><span class="v">${ctx.avg_tps || 0} t/s</span><span class="s">失败重试 ${stats.failure_count || 0} 次</span></div>
  </section>

  <section class="card">
    <div class="chdr"><span>上下文窗口增长曲线</span><span class="mono" style="font-size:11px;color:var(--muted)">${turns.length} 轮模型调用</span></div>
    ${svgChart}
  </section>

  ${health && (health.findings || []).length ? `
  <section class="card">
    <div class="chdr"><span>健康体检与优化处方</span><span class="pill ${health.score >= 72 ? 'ok' : 'bad'}">${health.score}/100 · ${clean(health.label)}</span></div>
    ${health.findings.map((f) => `<div class="item"><strong>${clean(f.title)}</strong><div style="color:var(--muted);margin-top:2px">${clean(f.detail)}</div></div>`).join('')}
  </section>` : ''}

  ${drops.length ? `
  <section class="card">
    <div class="chdr"><span>缓存跌落归因</span><span class="mono" style="font-size:11px;color:var(--muted)">${drops.length} 次</span></div>
    ${drops.slice(0, 8).map((d) => `<div class="item"><span class="mono"><strong>#${d.step_index}</strong> · ${clean(d.cause_label)} · <span style="color:var(--red)">${fmtPct(d.prev_hit_rate)} → ${fmtPct(d.hit_rate)}</span></span><div style="color:var(--muted);margin-top:2px">${clean(d.cause_detail)}</div></div>`).join('')}
  </section>` : ''}

  ${uTurns.length ? `
  <section class="card">
    <div class="chdr"><span>轮次耗时明细（最近 20 轮）</span></div>
    <div style="overflow-x:auto"><table><thead><tr><th>轮次</th><th>触发提示词</th><th>耗时</th><th>缓存命中</th><th>重试</th></tr></thead><tbody>
      ${uTurns.slice(-20).map((u) => `<tr><td class="mono">#${u.turn_num}</td><td>${clean(String(u.trigger || '—').slice(0, 80))}</td><td class="mono">${fmtPreciseDur(u.total_s)}</td><td class="mono" style="color:var(--green)">${fmtPct(u.cache_hit_rate)}</td><td class="mono">${u.retry_count || 0}</td></tr>`).join('')}
    </tbody></table></div>
  </section>` : ''}

  ${files.length ? `
  <section class="card">
    <div class="chdr"><span>涉及文件清单（Top 20）</span></div>
    <div style="overflow-x:auto"><table><thead><tr><th>文件</th><th>读 / 改 / 写</th><th>估算行变更</th><th>最近步骤</th></tr></thead><tbody>
      ${files.map((f) => `<tr><td class="mono">${clean(f.short_path || f.path)}</td><td class="mono">${f.read || 0} / ${f.edit || 0} / ${f.write || 0}</td><td class="mono"><span style="color:var(--green)">+${f.added_lines || 0}</span> <span style="color:var(--red)">-${f.removed_lines || 0}</span></td><td class="mono">#${f.last_idx}</td></tr>`).join('')}
    </tbody></table></div>
  </section>` : ''}

  ${cmds.length ? `
  <section class="card">
    <div class="chdr"><span>最近终端命令（Top 20）</span></div>
    ${cmds.map((c) => `<div class="item mono" style="font-size:11px"><strong>#${c.idx} [${clean(c.program)}]</strong> ${c.exit_code !== null && c.exit_code !== undefined ? `(exit ${c.exit_code})` : ''} · $ ${clean(String(c.command || '').slice(0, 140))}</div>`).join('')}
  </section>` : ''}

  <div class="foot">Generated locally by AGY Context v2.0.0 · 100% Pure Read-Only · Zero External Assets</div>
</div>
</body>
</html>`;
    }

    function downloadTextFile(filename, text, mime = 'text/plain;charset=utf-8') {
      const blob = new Blob([text], { type: mime });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    function initExportController() {
      const modalHtml = `
        <div id="expBackdrop" class="upd-backdrop" role="dialog" aria-modal="true" aria-label="导出会话复盘报告">
          <div class="upd-modal exp-modal">
            <div class="upd-hdr">
              <div class="upd-title">导出会话复盘报告</div>
              <button id="expClose" class="upd-close" title="关闭 (Esc)">×</button>
            </div>
            <div class="upd-opt">
              <label><input type="checkbox" id="expRedactChk" checked /> 隐私脱敏（自动隐藏用户名路径、邮箱与疑似密钥）</label>
            </div>
            <pre id="expPreview" class="exp-pre"></pre>
            <div class="upd-actions">
              <button id="expBtnJson" class="upd-act-btn">${tr('下载 JSON', 'JSON')}</button>
              <button id="expBtnHtml" class="upd-act-btn">${tr('下载交互 HTML', 'Interactive HTML')}</button>
              <button id="expBtnMd" class="upd-act-btn">${tr('下载 .md', '.md')}</button>
              <button id="expBtnCopy" class="upd-act-btn primary">${tr('复制 Markdown', 'Copy MD')}</button>
            </div>
          </div>
        </div>`;
      document.body.insertAdjacentHTML('beforeend', modalHtml);

      const backdrop = $('expBackdrop');
      const chkRedact = $('expRedactChk');
      const preview = $('expPreview');

      function refreshPreview() {
        preview.textContent = buildSessionMarkdown(state.lastData, { redact: chkRedact.checked });
      }

      function openExport() {
        if (!state.lastData?.active) {
          showToast('当前暂无可导出的会话数据');
          return;
        }
        refreshPreview();
        backdrop.classList.add('open');
      }

      function closeExport() {
        backdrop.classList.remove('open');
      }

      window.__agyOpenExport = openExport;
      window.__agyCloseExport = closeExport;

      const btn = $('exportBtn');
      if (btn) btn.addEventListener('click', openExport);
      $('expClose').addEventListener('click', closeExport);
      backdrop.addEventListener('click', (e) => { if (e.target === backdrop) closeExport(); });
      chkRedact.addEventListener('change', refreshPreview);

      $('expBtnCopy').addEventListener('click', () => {
        const md = buildSessionMarkdown(state.lastData, { redact: chkRedact.checked });
        navigator.clipboard?.writeText(md).then(() => showToast('已复制 Markdown 复盘报告')).catch(() => showToast('复制失败，请手动选中复制'));
      });

      $('expBtnMd').addEventListener('click', () => {
        const md = buildSessionMarkdown(state.lastData, { redact: chkRedact.checked });
        const cid = (state.lastData?.session?.conversation_id || 'session').slice(0, 8);
        downloadTextFile(`agy-context-${cid}.md`, md, 'text/markdown;charset=utf-8');
        showToast('已导出 Markdown 报告');
      });

      $('expBtnHtml').addEventListener('click', () => {
        const html = buildStandaloneHtmlReport(state.lastData, { redact: chkRedact.checked });
        const cid = (state.lastData?.session?.conversation_id || 'session').slice(0, 8);
        downloadTextFile(`agy-context-${cid}-report.html`, html, 'text/html;charset=utf-8');
        showToast(tr('已导出独立可交互 HTML 报告', 'Exported interactive HTML report'));
      });

      $('expBtnJson').addEventListener('click', () => {
        const raw = JSON.stringify(state.lastData || {}, null, 2);
        const text = chkRedact.checked ? redactSensitiveText(raw) : raw;
        const cid = (state.lastData?.session?.conversation_id || 'session').slice(0, 8);
        downloadTextFile(`agy-context-${cid}.json`, text, 'application/json;charset=utf-8');
        showToast('已导出 JSON 快照');
      });
    }
