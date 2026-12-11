import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Response, SidecarApp } from 'sidecar_sdk';
import { compareSessions, detectAllAdapters, getSessionNote, listNotedSessions, loadNotesStore, readActivity, readAnalytics, readBurnRate, saveSessionNote, searchCrossSessions } from '../../reader.mjs';
import { applyUpdate, checkUpdate, getLocalVersion, GITHUB_REPO, RELEASES_PAGE } from '../../updater.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const UI_HTML_PATH = path.resolve(__dirname, '../../ui.html');

const app = new SidecarApp();

// Lightweight in-memory cache for cross-session analytics (15s TTL)
const analyticsCache = new Map();
const ANALYTICS_TTL_MS = 15_000;

function jsonRes(data, status = 200) {
  return new Response(JSON.stringify(data), {
    contentType: 'application/json; charset=utf-8',
    status,
    headers: {
      'Cache-Control': 'no-store',
    },
  });
}

function safeCall(fn, fallbackBase) {
  try {
    return fn();
  } catch (err) {
    return {
      ok: false,
      checked_at: Date.now() / 1000,
      ...fallbackBase,
      warning: `读取器执行异常: ${err?.message || String(err)}`,
    };
  }
}

// 1. Serve aux pane UI
app.page('/', () => {
  const html = fs.readFileSync(UI_HTML_PATH, 'utf8');
  return new Response(html, {
    contentType: 'text/html; charset=utf-8',
    status: 200,
    headers: {
      'Cache-Control': 'no-store',
    },
  });
});

// 2. Live session activity + context + commands + files + fleet (read-only)
app.api('/api/activity', async (data) => {
  const rawSession = typeof data?.session === 'string' ? data.session.trim() : '';
  const selectedSession = rawSession && /^[a-zA-Z0-9_-]{4,80}$/.test(rawSession) ? rawSession : '';
  const isHostDefault = Boolean(selectedSession) && (data?.host === '1' || data?.host === 'true');
  const rawLimit = data?.limit !== undefined ? Number(data.limit) : 0;
  const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(50000, Math.floor(rawLimit)) : 0;
  const viewMode = data?.view === 'full' ? 'full' : 'window';
  const rawCtxLimit = Number(data?.ctx_limit || 512_000);
  const ctxLimit = Number.isFinite(rawCtxLimit) ? Math.max(10_000, Math.min(4_000_000, Math.floor(rawCtxLimit))) : 512_000;

  const payload = safeCall(
    () => readActivity({ selectedSession, limit, isHostDefault, viewMode, ctxLimit }),
    { active: false, sessions: [], session: null, stats: null, steps: [] },
  );
  return jsonRes(payload, 200);
}, 'GET');

// 3. Cross-session macro insights (read-only, cached 15s)
app.api('/api/analytics', async (data) => {
  const allowed = new Set(['today', '7d', '30d', 'all']);
  const range = allowed.has(data?.range) ? data.range : '7d';
  const force = data?.force === '1' || data?.force === 'true';

  const allowedSources = new Set(['all', 'antigravity', 'codex', 'claude-code', 'gemini-cli']);
  const source = allowedSources.has(data?.source) ? data.source : 'all';
  const cacheKey = `${range}|${source}`;
  const cached = analyticsCache.get(cacheKey);
  if (!force && cached && Date.now() - cached.ts < ANALYTICS_TTL_MS) {
    return jsonRes(cached.data, 200);
  }

  const payload = safeCall(() => readAnalytics(range, { source }), { range, source, sessions: [] });
  if (payload?.ok) {
    analyticsCache.set(cacheKey, { ts: Date.now(), data: payload });
  }
  return jsonRes(payload, 200);
}, 'GET');

// 3.5 Cross-session full-text search (read-only, cached index)
app.api('/api/search', async (data) => {
  const query = typeof data?.q === 'string' ? data.q.trim().slice(0, 200) : '';
  const allowedKinds = new Set(['all', 'command', 'error', 'file', 'user']);
  const kind = allowedKinds.has(data?.kind) ? data.kind : 'all';
  const allowedRanges = new Set(['today', '7d', '30d', 'all']);
  const range = allowedRanges.has(data?.range) ? data.range : '30d';
  const rawLimit = Number(data?.limit || 60);
  const limit = Number.isFinite(rawLimit) ? Math.max(1, Math.min(200, Math.floor(rawLimit))) : 60;
  const payload = safeCall(
    () => searchCrossSessions({ query, kind, range, limit }),
    { query, kind, range, scanned_sessions: 0, total_matches: 0, items: [] },
  );
  return jsonRes(payload, 200);
}, 'GET');

// 3.6 Cross-session A/B comparison (read-only)
app.api('/api/compare', async (data) => {
  const cleanId = (v) => (typeof v === 'string' && /^[a-zA-Z0-9_.:-]{4,140}$/.test(v.trim()) ? v.trim() : '');
  const cidA = cleanId(data?.a);
  const cidB = cleanId(data?.b);
  const payload = safeCall(
    () => compareSessions(cidA, cidB),
    { a: null, b: null, metrics: [] },
  );
  return jsonRes(payload, 200);
}, 'GET');

// 3.7 Rolling N-hour burn-rate, registered adapters & local session notes (read-only DB + independent notes file)
app.api('/api/burn', async (data) => {
  const hrs = Number(data?.hours || 0) || null;
  const source = typeof data?.source === 'string' ? data.source : 'all';
  const payload = safeCall(() => readBurnRate({ windowHours: hrs, source }), { burn_rate: null });
  return jsonRes(payload, 200);
}, 'GET');

app.api('/api/adapters', async () => {
  const payload = safeCall(() => ({ ok: true, adapters: detectAllAdapters() }), { adapters: [] });
  return jsonRes(payload, 200);
}, 'GET');

app.api('/api/notes', async (data) => {
  const cid = typeof data?.session === 'string' ? data.session.trim() : '';
  const payload = safeCall(
    () => (cid ? { ok: true, conversation_id: cid, entry: getSessionNote(cid) } : { ok: true, ...loadNotesStore(), items: listNotedSessions() }),
    { sessions: {}, items: [] },
  );
  return jsonRes(payload, 200);
}, 'GET');

app.api('/api/notes', async (data) => {
  const cid = typeof data?.conversation_id === 'string' ? data.conversation_id.trim() : '';
  if (!cid) return jsonRes({ ok: false, error: 'Missing conversation_id' }, 400);
  const payload = safeCall(() => {
    const r = saveSessionNote(cid, {
      starred: data?.starred,
      tags: data?.tags,
      note: data?.note,
    });
    analyticsCache.clear();
    return r;
  }, { ok: false });
  return jsonRes(payload, payload.ok ? 200 : 400);
}, 'POST');

// 4. Local plugin version info (zero network)
app.api('/api/version', () => {
  return jsonRes({
    ok: true,
    version: getLocalVersion(),
    repo: GITHUB_REPO,
    releases_url: RELEASES_PAGE,
  }, 200);
}, 'GET');

// 5. Online update check (only triggered by user click or explicit opt-in)
app.api('/api/update/check', async () => {
  const payload = await checkUpdate();
  return jsonRes(payload, 200);
}, 'GET');

// 6. Online update apply (SHA-256 verified + atomic rollback + graceful sidecar hot-restart)
app.api('/api/update/apply', async (data) => {
  const force = data?.force === true || data?.force === '1' || data?.force === 'true';
  const payload = await applyUpdate({ force });
  if (payload?.ok && payload?.updated && payload?.sidecar_restart_needed) {
    // Let HTTP response flush cleanly; Antigravity sidecar `restart_policy: always` respawns fresh code
    setTimeout(() => process.exit(0), 700);
  }
  return jsonRes(payload, 200);
}, 'POST');

app.run();
