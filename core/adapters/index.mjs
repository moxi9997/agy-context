/**
 * AGY Context — Multi-Agent Telemetry Adapter Registry.
 */

import { createAntigravityAdapter } from './antigravity.mjs';
import { createDefaultExternalAdapters } from './jsonl-agent.mjs';

const registry = new Map();

export function registerAdapter(adapter) {
  if (!adapter || typeof adapter.id !== 'string' || typeof adapter.detect !== 'function') {
    throw new Error('Adapter must provide string `id` and function `detect()`');
  }
  registry.set(adapter.id, adapter);
  return adapter;
}

export function listAdapters() {
  return Array.from(registry.values());
}

export function detectAllAdapters() {
  return listAdapters().map((a) => ({
    id: a.id,
    name: a.name,
    kind: a.kind || 'custom',
    primary: Boolean(a.primary),
    ...a.detect(),
  }));
}

export function listExternalSessions({ source = 'all', cutoffSec = 0, limit = 60 } = {}) {
  const out = [];
  for (const adapter of listAdapters()) {
    if (adapter.primary) continue;
    if (source !== 'all' && adapter.id !== source) continue;
    if (typeof adapter.listSessions !== 'function') continue;
    try {
      const items = adapter.listSessions({ cutoffSec, limit });
      if (Array.isArray(items)) out.push(...items);
    } catch {}
  }
  return out.sort((a, b) => (b.updated_ts || 0) - (a.updated_ts || 0));
}

export function readExternalSessionDetail(prefixedId) {
  const raw = String(prefixedId || '').trim();
  const sep = raw.indexOf(':');
  if (sep <= 0) return null;
  const sourceId = raw.slice(0, sep);
  const rawId = raw.slice(sep + 1);
  const adapter = registry.get(sourceId);
  if (!adapter || adapter.primary || typeof adapter.readDetail !== 'function') return null;
  try {
    return adapter.readDetail(rawId);
  } catch {
    return null;
  }
}

export function searchExternalSessions({ query = '', kind = 'all', cutoffSec = 0, limit = 40, source = 'all' } = {}) {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return { scanned: 0, items: [] };
  const tokens = q.split(/\s+/).filter(Boolean).slice(0, 6);
  const sessions = listExternalSessions({ source, cutoffSec, limit: 60 });
  const items = [];
  for (const s of sessions) {
    for (const ent of s._search_entries || []) {
      if (kind !== 'all' && ent.kind !== kind) continue;
      const hay = `${s.title} ${s.workspace} ${s.source} ${ent.label || ''} ${ent.summary || ''} ${ent.snippet || ''}`.toLowerCase();
      if (!tokens.every((t) => hay.includes(t))) continue;
      items.push({
        conversation_id: s.conversation_id,
        source: s.source,
        session_title: s.title,
        workspace: s.workspace,
        idx: ent.idx || 1,
        kind: ent.kind || 'user',
        label: ent.label || s.source,
        summary: ent.summary || '',
        snippet: ent.snippet || '',
        created_ts: ent.created_ts || s.updated_ts || 0,
      });
      if (items.length >= limit) return { scanned: sessions.length, items };
    }
  }
  return { scanned: sessions.length, items };
}

// Register built-in read-only adapters
registerAdapter(createAntigravityAdapter());
for (const ext of createDefaultExternalAdapters()) {
  registerAdapter(ext);
}
