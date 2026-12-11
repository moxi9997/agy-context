/**
 * AGY Context — Pure Local Independent Session Notes / Stars / Tags Store (`~/.agy-context-notes.json`).
 * NEVER touches Antigravity databases, WAL files, or host configs.
 * Zero external dependencies; atomic tmp+rename persistence.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export function getNotesPath(env = process.env) {
  const custom = env && typeof env.AGY_CONTEXT_NOTES === 'string' ? env.AGY_CONTEXT_NOTES.trim() : '';
  if (custom) return path.resolve(custom);
  return path.join(os.homedir(), '.agy-context-notes.json');
}

function normalizeTags(raw) {
  const arr = Array.isArray(raw)
    ? raw
    : (typeof raw === 'string' ? raw.split(/[,\uFF0C]/) : []);
  const seen = new Set();
  const out = [];
  for (const t of arr) {
    const clean = String(t || '').trim().slice(0, 32);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= 12) break;
  }
  return out;
}

function normalizeEntry(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const starred = Boolean(src.starred);
  const tags = normalizeTags(src.tags);
  const note = String(src.note ?? '').trim().slice(0, 2000);
  const updated_at = Number(src.updated_at || 0) || Math.floor(Date.now() / 1000);
  return { starred, tags, note, updated_at };
}

export function loadNotesStore({ notesPath = getNotesPath() } = {}) {
  try {
    const raw = JSON.parse(fs.readFileSync(notesPath, 'utf8'));
    const sessions = {};
    if (raw && typeof raw.sessions === 'object' && raw.sessions !== null) {
      for (const [cid, entry] of Object.entries(raw.sessions)) {
        if (!cid) continue;
        const norm = normalizeEntry(entry);
        if (norm.starred || norm.tags.length || norm.note) {
          sessions[cid] = norm;
        }
      }
    }
    return { version: 1, sessions };
  } catch {
    return { version: 1, sessions: {} };
  }
}

export function getSessionNote(conversationId, opts = {}) {
  const cid = String(conversationId || '').trim();
  if (!cid) return { starred: false, tags: [], note: '', updated_at: 0 };
  const store = loadNotesStore(opts);
  return store.sessions[cid] || { starred: false, tags: [], note: '', updated_at: 0 };
}

export function saveSessionNote(conversationId, patch = {}, { notesPath = getNotesPath() } = {}) {
  const cid = String(conversationId || '').trim();
  if (!cid || cid.length > 160) {
    throw new Error('Invalid conversationId');
  }
  const store = loadNotesStore({ notesPath });
  const prev = store.sessions[cid] || { starred: false, tags: [], note: '', updated_at: 0 };
  const next = normalizeEntry({
    starred: patch.starred !== undefined ? Boolean(patch.starred) : prev.starred,
    tags: patch.tags !== undefined ? patch.tags : prev.tags,
    note: patch.note !== undefined ? patch.note : prev.note,
    updated_at: Math.floor(Date.now() / 1000),
  });

  if (!next.starred && !next.tags.length && !next.note) {
    delete store.sessions[cid];
  } else {
    store.sessions[cid] = next;
  }

  fs.mkdirSync(path.dirname(notesPath), { recursive: true });
  const tmpPath = `${notesPath}.tmp-${process.pid}-${Date.now()}`;
  fs.writeFileSync(tmpPath, JSON.stringify(store, null, 2) + '\n', 'utf8');
  try {
    fs.renameSync(tmpPath, notesPath);
  } catch {
    fs.copyFileSync(tmpPath, notesPath);
    try { fs.unlinkSync(tmpPath); } catch {}
  }

  return { ok: true, conversation_id: cid, entry: store.sessions[cid] || { starred: false, tags: [], note: '', updated_at: 0 } };
}

export function listNotedSessions({ starredOnly = false, tag = '' } = {}, opts = {}) {
  const store = loadNotesStore(opts);
  const tagLower = String(tag || '').trim().toLowerCase();
  const out = [];
  for (const [cid, entry] of Object.entries(store.sessions)) {
    if (starredOnly && !entry.starred) continue;
    if (tagLower && !entry.tags.some((t) => t.toLowerCase() === tagLower)) continue;
    out.push({ conversation_id: cid, ...entry });
  }
  return out.sort((a, b) => (b.updated_at || 0) - (a.updated_at || 0));
}
