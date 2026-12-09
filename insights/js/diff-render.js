// Compact unified diff renderer for Global Dashboard file activity
function renderAppDiffHunks(hunks) {
  if (!Array.isArray(hunks) || !hunks.length) return '';
  return `<div class="app-diff-wrap">${hunks.map((h) => {
    const out = [];
    for (const l of h.context_before || []) out.push(`<div class="diff-ln ctx">  ${K(l)}</div>`);
    for (const l of h.old_lines || []) out.push(`<div class="diff-ln del">- ${K(l)}</div>`);
    for (const l of h.new_lines || []) out.push(`<div class="diff-ln add">+ ${K(l)}</div>`);
    for (const l of h.context_after || []) out.push(`<div class="diff-ln ctx">  ${K(l)}</div>`);
    if (h.truncated) {
      out.push(`<div class="diff-ln ctx">  … (${trApp('已截断预览，完整变更共', 'Truncated preview, total')} -${h.old_total || 0}/+${h.new_total || 0} ${trApp('行', 'lines')})</div>`);
    }
    return `<div class="diff-hunk">${out.join('')}</div>`;
  }).join('')}</div>`;
}
