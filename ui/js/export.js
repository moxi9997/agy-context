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
              <button id="expBtnJson" class="upd-act-btn">下载 JSON</button>
              <button id="expBtnMd" class="upd-act-btn">下载 .md</button>
              <button id="expBtnCopy" class="upd-act-btn primary">复制 Markdown</button>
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

      $('expBtnJson').addEventListener('click', () => {
        const raw = JSON.stringify(state.lastData || {}, null, 2);
        const text = chkRedact.checked ? redactSensitiveText(raw) : raw;
        const cid = (state.lastData?.session?.conversation_id || 'session').slice(0, 8);
        downloadTextFile(`agy-context-${cid}.json`, text, 'application/json;charset=utf-8');
        showToast('已导出 JSON 快照');
      });
    }
