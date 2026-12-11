/**
 * AGY Context — Multi-Agent Source Switcher + Local Session Star / Tag / Note UI.
 * Persists annotations purely to `~/.agy-context-notes.json` via MCP `save_session_note`.
 */

function renderSourceBadge(src) {
  const s = String(src || 'antigravity');
  if (s === 'codex') return `<span class="src-badge src-codex">Codex</span>`;
  if (s === 'claude-code') return `<span class="src-badge src-claude">Claude</span>`;
  if (s === 'gemini-cli') return `<span class="src-badge src-gemini">Gemini</span>`;
  return `<span class="src-badge src-agy">AGY</span>`;
}

function renderSourceAndNotesBar(analytics) {
  const sc = analytics?.source_counts || { all: 0, antigravity: 0, codex: 0, 'claude-code': 0, 'gemini-cli': 0 };
  const curSrc = C.sourceFilter || analytics?.source || 'all';
  const tags = Array.isArray(analytics?.all_tags) ? analytics.all_tags : [];
  const starredCnt = (analytics?.sessions || []).filter((s) => s.starred).length;

  const srcBtns = [
    ['all', trApp('全部 Agent', 'All Agents'), sc.all || (analytics?.sessions || []).length],
    ['antigravity', 'Antigravity', sc.antigravity || 0],
    ['codex', 'Codex', sc.codex || 0],
    ['claude-code', 'Claude', sc['claude-code'] || 0],
    ['gemini-cli', 'Gemini CLI', sc['gemini-cli'] || 0],
  ].filter(([k, , cnt]) => k === 'all' || k === 'antigravity' || cnt > 0 || curSrc === k);

  return `
    <section class="multi-src-bar">
      <div class="seg-group" role="tablist" aria-label="Agent Source">
        ${srcBtns.map(([k, lbl, cnt]) => `<button class="seg-btn ${curSrc === k ? 'active' : ''}" data-src-filter="${k}">${K(lbl)} <span class="mono" style="opacity:.75">${cnt}</span></button>`).join('')}
      </div>
      <div class="notes-filter-chips">
        <button class="btn ${C.onlyStarred ? 'active' : ''}" id="btnFilterStarred" style="padding:3px 9px;font-size:11px">★ ${trApp('已星标', 'Starred')}${starredCnt ? ` (${starredCnt})` : ''}</button>
        ${tags.slice(0, 8).map((t) => `<button class="btn ${C.selectedTag === t ? 'active' : ''}" data-tag-filter="${K(t)}" style="padding:3px 8px;font-size:10.5px">#${K(t)}</button>`).join('')}
        ${(C.onlyStarred || C.selectedTag) ? `<button class="btn" id="btnClearNoteFilter" style="padding:3px 8px;font-size:10.5px">${trApp('重置', 'Reset')}</button>` : ''}
      </div>
    </section>`;
}

function renderSessionNoteModal() {
  if (!C.noteModalCid) return '';
  const sess = (C.analytics?.sessions || []).find((s) => s.conversation_id === C.noteModalCid) || {
    conversation_id: C.noteModalCid,
    title: C.noteModalCid,
    starred: false,
    tags: [],
    note: '',
  };
  const tagsVal = (sess.tags || []).join(', ');
  return `
    <div id="noteModalBg" class="cmdk-backdrop">
      <div class="cmdk-box" style="max-width:460px">
        <div class="cmdk-top">
          <span style="color:var(--amber);font-weight:700">★</span>
          <div style="flex:1;min-width:0;font-size:12.5px;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${trApp('会话星标与复盘批注', 'Session Star, Tags & Note')}</div>
          <button class="btn" id="btnCloseNoteModal" style="padding:2px 7px">×</button>
        </div>
        <div style="padding:12px 14px;display:flex;flex-direction:column;gap:10px">
          <div class="dim" style="font-size:11px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${K(sess.title)}</div>
          <label style="display:flex;align-items:center;gap:7px;font-size:12px;cursor:pointer">
            <input type="checkbox" id="chkNoteStar" ${sess.starred ? 'checked' : ''} />
            <span>${trApp('标记为星标重要会话', 'Star this session')}</span>
          </label>
          <div style="display:flex;flex-direction:column;gap:4px">
            <label for="inpNoteTags" class="dim" style="font-size:11px">${trApp('标签（逗号分隔，如：排障, 性能优化）', 'Tags (comma-separated)')}</label>
            <input id="inpNoteTags" class="search-in" type="text" value="${K(tagsVal)}" placeholder="refactor, bugfix, perf" style="width:100%" />
          </div>
          <div style="display:flex;flex-direction:column;gap:4px">
            <label for="inpNoteBody" class="dim" style="font-size:11px">${trApp('复盘批注（仅保存于 ~/.agy-context-notes.json）', 'Notes (stored locally in ~/.agy-context-notes.json)')}</label>
            <textarea id="inpNoteBody" class="note-ta" rows="4" placeholder="${trApp('记录关键结论、根因或下次优化方向…', 'Capture key takeaways, root causes, or next steps…')}">${K(sess.note || '')}</textarea>
          </div>
          <div style="display:flex;justify-content:flex-end;gap:8px;padding-top:2px">
            <button class="btn" id="btnCancelNote">${trApp('取消', 'Cancel')}</button>
            <button class="btn active" id="btnSaveNote">${trApp('保存批注', 'Save Note')}</button>
          </div>
        </div>
      </div>
    </div>`;
}

async function persistSessionNoteApp(cid, patch) {
  const list = C.analytics?.sessions || [];
  const target = list.find((s) => s.conversation_id === cid);
  if (target) {
    if (patch.starred !== undefined) target.starred = Boolean(patch.starred);
    if (patch.tags !== undefined) {
      target.tags = Array.isArray(patch.tags)
        ? patch.tags
        : String(patch.tags || '').split(/[,\uFF0C]/).map((x) => x.trim()).filter(Boolean);
    }
    if (patch.note !== undefined) target.note = String(patch.note || '').trim();
  }
  const tagSet = new Set();
  for (const s of list) for (const t of (s.tags || [])) tagSet.add(t);
  if (C.analytics) C.analytics.all_tags = Array.from(tagSet).sort();
  Ie();
  try {
    await Zr.callServerTool({
      name: 'save_session_note',
      arguments: {
        conversation_id: cid,
        starred: target ? target.starred : Boolean(patch.starred),
        tags: target ? target.tags : [],
        note: target ? target.note : '',
      },
    });
  } catch (err) {
    console.error('save_session_note failed:', err);
  }
}

function bindSourceAndNotesEvents() {
  document.querySelectorAll('[data-src-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextSrc = btn.dataset.srcFilter || 'all';
      if (nextSrc === (C.sourceFilter || 'all')) return;
      C.sourceFilter = nextSrc;
      vz(C.range || '7d');
    });
  });

  const bStar = document.getElementById('btnFilterStarred');
  if (bStar) bStar.addEventListener('click', () => { C.onlyStarred = !C.onlyStarred; Ie(); });

  document.querySelectorAll('[data-tag-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const t = btn.dataset.tagFilter || '';
      C.selectedTag = C.selectedTag === t ? '' : t;
      Ie();
    });
  });

  const bClr = document.getElementById('btnClearNoteFilter');
  if (bClr) bClr.addEventListener('click', () => { C.onlyStarred = false; C.selectedTag = ''; Ie(); });

  document.querySelectorAll('[data-star-cid]').forEach((btn) => {
    btn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      const cid = btn.dataset.starCid;
      const cur = (C.analytics?.sessions || []).find((s) => s.conversation_id === cid);
      persistSessionNoteApp(cid, { starred: !(cur && cur.starred) });
    });
  });

  document.querySelectorAll('[data-note-cid]').forEach((btn) => {
    btn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      C.noteModalCid = btn.dataset.noteCid;
      Ie();
    });
  });

  const noteBg = document.getElementById('noteModalBg');
  const closeNote = () => { C.noteModalCid = ''; Ie(); };
  if (noteBg) noteBg.addEventListener('click', (ev) => { if (ev.target === noteBg) closeNote(); });
  document.getElementById('btnCloseNoteModal')?.addEventListener('click', closeNote);
  document.getElementById('btnCancelNote')?.addEventListener('click', closeNote);
  document.getElementById('btnSaveNote')?.addEventListener('click', () => {
    const cid = C.noteModalCid;
    const starred = Boolean(document.getElementById('chkNoteStar')?.checked);
    const tags = document.getElementById('inpNoteTags')?.value || '';
    const note = document.getElementById('inpNoteBody')?.value || '';
    C.noteModalCid = '';
    persistSessionNoteApp(cid, { starred, tags, note });
  });
}
