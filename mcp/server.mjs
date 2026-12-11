import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';
import { compareSessions, getSessionNote, listNotedSessions, readActivity, readAnalytics, saveSessionNote, searchCrossSessions } from '../reader.mjs';
import { applyUpdate, checkUpdate, getLocalVersion, GITHUB_REPO, RELEASES_PAGE } from '../updater.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_HTML_PATH = path.resolve(__dirname, 'insights_app.html');
const APP_URI = 'ui://agy-context/insights.html';

function safeCall(fn) {
  try {
    return fn();
  } catch (err) {
    return { ok: false, warning: err?.message || String(err) };
  }
}

function writeMessage(msg) {
  process.stdout.write(JSON.stringify(msg) + '\n');
}

function sendResult(id, result) {
  writeMessage({ jsonrpc: '2.0', id, result });
}

function sendError(id, code, message) {
  writeMessage({ jsonrpc: '2.0', id, error: { code, message } });
}

const TOOLS = [
  {
    name: 'open_agy_context',
    title: 'AGY Context',
    description:
      'Open the AGY Context global insights dashboard: cross-session token usage, cache hit rate, 7-day trend, 8-week activity heatmap, tool/skill/model rankings, and live session drill-down (100% read-only).',
    inputSchema: {
      type: 'object',
      properties: {
        range: {
          type: 'string',
          enum: ['today', '7d', '30d', 'all'],
          description: 'Optional time window for global insights (default: 7d).',
        },
      },
    },
    _meta: {
      ui: { resourceUri: APP_URI },
      'com.google.antigravity/ui': {
        entrypoints: [{ type: 'global', title: 'AGY Context' }],
      },
    },
  },
  {
    name: 'get_global_insights',
    title: 'Get Global Insights',
    description: 'App-only tool to fetch cross-session global insights for a selected time range.',
    inputSchema: {
      type: 'object',
      properties: {
        range: { type: 'string', enum: ['today', '7d', '30d', 'all'] },
        source: { type: 'string', enum: ['all', 'antigravity', 'codex', 'claude-code', 'gemini-cli'] },
      },
    },
    _meta: {
      ui: { visibility: ['app'] },
    },
  },
  {
    name: 'get_session_detail',
    title: 'Get Session Detail',
    description: 'App-only tool to inspect a single session activity, context window, commands, files, and fleet.',
    inputSchema: {
      type: 'object',
      properties: {
        session: { type: 'string' },
        limit: { type: 'number' },
        view: { type: 'string', enum: ['window', 'full'] },
        ctx_limit: { type: 'number' },
      },
    },
    _meta: {
      ui: { visibility: ['app'] },
    },
  },
  {
    name: 'search_sessions',
    title: 'Search Across Sessions',
    description: 'App-only tool to search commands, errors, files, and user prompts across recent sessions.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string' },
        kind: { type: 'string', enum: ['all', 'command', 'error', 'file', 'user'] },
        range: { type: 'string', enum: ['today', '7d', '30d', 'all'] },
        limit: { type: 'number' },
      },
    },
    _meta: {
      ui: { visibility: ['app'] },
    },
  },
  {
    name: 'compare_sessions',
    title: 'Compare Two Sessions (A/B)',
    description: 'App-only tool to compare timing, TTFT, TPS, cache hit rate, tokens, cost, and retries between two sessions.',
    inputSchema: {
      type: 'object',
      properties: {
        session_a: { type: 'string' },
        session_b: { type: 'string' },
      },
      required: ['session_a', 'session_b'],
    },
    _meta: {
      ui: { visibility: ['app'] },
    },
  },
  {
    name: 'save_session_note',
    title: 'Save Session Star, Tags & Note',
    description: 'App-only tool to save star/tags/note for a session in independent local ~/.agy-context-notes.json (never writes to Antigravity DB).',
    inputSchema: {
      type: 'object',
      properties: {
        conversation_id: { type: 'string' },
        starred: { type: 'boolean' },
        tags: { type: 'array', items: { type: 'string' } },
        note: { type: 'string' },
      },
      required: ['conversation_id'],
    },
    _meta: { ui: { visibility: ['app'] } },
  },
  {
    name: 'get_session_notes',
    title: 'List Session Notes & Stars',
    description: 'App-only tool to list starred or tagged sessions from local ~/.agy-context-notes.json.',
    inputSchema: {
      type: 'object',
      properties: {
        starred_only: { type: 'boolean' },
        tag: { type: 'string' },
      },
    },
    _meta: { ui: { visibility: ['app'] } },
  },
  {
    name: 'check_update',
    title: 'Check Plugin Update',
    description: 'App-only tool to check GitHub Releases for a newer version of AGY Context.',
    inputSchema: { type: 'object', properties: {} },
    _meta: {
      ui: { visibility: ['app'] },
    },
  },
  {
    name: 'apply_update',
    title: 'Apply Plugin Update',
    description: 'App-only tool to download, SHA-256 verify, and apply the latest AGY Context release.',
    inputSchema: {
      type: 'object',
      properties: {
        force: { type: 'boolean' },
      },
    },
    _meta: {
      ui: { visibility: ['app'] },
    },
  },
];

const RESOURCES = [
  {
    uri: APP_URI,
    name: 'AGY Context Insights App',
    description: 'Interactive global context insights dashboard for Antigravity.',
    mimeType: 'text/html;profile=mcp-app',
    _meta: {
      ui: { prefersBorder: false },
    },
  },
];

function summarizeAnalytics(data) {
  const k = data?.kpi || {};
  return (
    `AGY Context (${data?.range || '7d'}): ` +
    `${k.session_count || 0} sessions (${k.running_count || 0} running), ` +
    `${k.total_tokens || 0} tokens, ` +
    `${((k.avg_cache_hit_rate || 0) * 100).toFixed(1)}% cache hit, ` +
    `${k.total_failures || 0} API retries.`
  );
}

function buildGuardedSessionDetail({ selectedSession = '', limit = 120, viewMode = 'window', ctxLimit = 512_000 } = {}) {
  const data = safeCall(() => readActivity({ selectedSession, limit, viewMode, ctxLimit }));
  // Adaptive payload guard: keep strictly below MCP 1 MiB trajectory cap even on 3000+ step sessions
  if (Array.isArray(data?.steps) && data.steps.length > 120) {
    data.steps = data.steps.slice(-120);
  }
  if (Array.isArray(data?.commands?.items) && data.commands.items.length > 80) {
    data.commands.items = data.commands.items.slice(0, 80);
  }
  if (Array.isArray(data?.files?.items)) {
    if (data.files.items.length > 100) data.files.items = data.files.items.slice(0, 100);
    for (const f of data.files.items) {
      if (Array.isArray(f.events) && f.events.length > 12) f.events = f.events.slice(0, 12);
      for (const ev of f.events || []) {
        if (Array.isArray(ev.diff_hunks) && ev.diff_hunks.length > 2) ev.diff_hunks = ev.diff_hunks.slice(0, 2);
      }
    }
  }
  if (Array.isArray(data?.context?.cache_drop_events) && data.context.cache_drop_events.length > 15) {
    data.context.cache_drop_events = data.context.cache_drop_events.slice(0, 15);
  }
  if (Array.isArray(data?.user_turns)) {
    for (const ut of data.user_turns) {
      if (Array.isArray(ut.substeps)) {
        for (const sb of ut.substeps) {
          if (sb.reply_text && sb.reply_text.length > 900) sb.reply_text = sb.reply_text.slice(0, 900) + '\n…';
          if (sb.thought_text && sb.thought_text.length > 400) sb.thought_text = sb.thought_text.slice(0, 400) + '…';
        }
      }
    }
  }
  if (Array.isArray(data?.context?.browser_categories)) {
    for (const cat of data.context.browser_categories) {
      if (Array.isArray(cat.items)) {
        if (cat.items.length > 30) cat.items = cat.items.slice(0, 30);
        for (const it of cat.items) {
          if (it.content && it.content.length > 2000) it.content = it.content.slice(0, 2000) + '\n…';
        }
      }
    }
  }
  if (Buffer.byteLength(JSON.stringify(data), 'utf8') > 820_000) {
    const uts = data?.user_turns || [];
    const keepFullFrom = Math.max(0, uts.length - 12);
    for (let i = 0; i < keepFullFrom; i++) {
      for (const sb of uts[i].substeps || []) {
        if (sb.reply_text && sb.reply_text.length > 180) sb.reply_text = sb.reply_text.slice(0, 180) + '…';
        sb.thought_text = '';
        if (Array.isArray(sb.tools) && sb.tools.length > 8) sb.tools = sb.tools.slice(0, 8);
      }
    }
    if (Array.isArray(data?.context?.browser_categories)) {
      for (const cat of data.context.browser_categories) {
        if (Array.isArray(cat.items)) {
          if (cat.items.length > 15) cat.items = cat.items.slice(0, 15);
          for (const it of cat.items) {
            if (it.content && it.content.length > 600) it.content = it.content.slice(0, 600) + '…';
          }
        }
      }
    }
    if (Array.isArray(data?.context?.turns) && data.context.turns.length > 200) {
      const step = Math.ceil(data.context.turns.length / 200);
      data.context.turns = data.context.turns.filter((_, idx, arr) => idx % step === 0 || idx === arr.length - 1);
    }
  }
  if (Buffer.byteLength(JSON.stringify(data), 'utf8') > 880_000) {
    data.steps = (data.steps || []).slice(-60);
    for (const f of data?.files?.items || []) {
      for (const ev of f.events || []) ev.diff_hunks = [];
    }
    for (const ut of data?.user_turns || []) {
      if (Array.isArray(ut.substeps) && ut.substeps.length > 15) {
        ut.substeps = ut.substeps.slice(-15);
      }
    }
    if (Array.isArray(data?.context?.browser_categories)) {
      for (const cat of data.context.browser_categories) {
        if (Array.isArray(cat.items)) {
          cat.items = cat.items.slice(0, 8).map((it) => ({ ...it, content: (it.content || '').slice(0, 260) }));
        }
      }
    }
  }
  return data;
}

async function handleRequest(req) {
  const { id, method, params } = req;
  if (id === undefined || id === null) {
    // Notification (e.g., notifications/initialized, notifications/cancelled)
    return;
  }

  try {
    if (method === 'initialize') {
      const protocolVersion = params?.protocolVersion || '2025-03-26';
      sendResult(id, {
        protocolVersion,
        capabilities: {
          tools: {},
          resources: {},
        },
        serverInfo: {
          name: 'agy-context',
          version: '1.0.0',
        },
      });
      return;
    }

    if (method === 'ping') {
      sendResult(id, {});
      return;
    }

    if (method === 'tools/list') {
      sendResult(id, { tools: TOOLS });
      return;
    }

    if (method === 'resources/list') {
      sendResult(id, { resources: RESOURCES });
      return;
    }

    if (method === 'resources/read') {
      const uri = params?.uri;
      if (uri !== APP_URI) {
        sendError(id, -32602, `Unknown resource URI: ${uri}`);
        return;
      }
      const html = fs.readFileSync(APP_HTML_PATH, 'utf8');
      sendResult(id, {
        contents: [
          {
            uri: APP_URI,
            mimeType: 'text/html;profile=mcp-app',
            text: html,
            _meta: { ui: { prefersBorder: false } },
          },
        ],
      });
      return;
    }

    if (method === 'tools/call') {
      const name = params?.name;
      const args = params?.arguments || {};

      if (name === 'open_agy_context' || name === 'get_global_insights') {
        const allowed = new Set(['today', '7d', '30d', 'all']);
        const range = allowed.has(args.range) ? args.range : '7d';
        const allowedSources = new Set(['all', 'antigravity', 'codex', 'claude-code', 'gemini-cli']);
        const source = allowedSources.has(args.source) ? args.source : 'all';
        const data = safeCall(() => readAnalytics(range, { source }));
        if (data && typeof data === 'object') {
          data.plugin_meta = {
            version: getLocalVersion(),
            repo: GITHUB_REPO,
            releases_url: RELEASES_PAGE,
          };
        }
        sendResult(id, {
          content: [{ type: 'text', text: summarizeAnalytics(data) }],
          structuredContent: data,
        });
        return;
      }

      if (name === 'search_sessions') {
        const query = typeof args.query === 'string' ? args.query.trim().slice(0, 200) : '';
        const allowedKinds = new Set(['all', 'command', 'error', 'file', 'user']);
        const kind = allowedKinds.has(args.kind) ? args.kind : 'all';
        const allowedRanges = new Set(['today', '7d', '30d', 'all']);
        const range = allowedRanges.has(args.range) ? args.range : '30d';
        const limit = Number.isFinite(Number(args.limit)) ? Math.max(1, Math.min(120, Math.floor(Number(args.limit)))) : 60;
        const res = safeCall(() => searchCrossSessions({ query, kind, range, limit }));
        sendResult(id, {
          content: [{ type: 'text', text: `Found ${res?.total_matches || 0} matches across ${res?.scanned_sessions || 0} sessions.` }],
          structuredContent: res,
        });
        return;
      }

      if (name === 'compare_sessions') {
        const cleanId = (v) => (typeof v === 'string' && /^[a-zA-Z0-9_.:-]{4,140}$/.test(v.trim()) ? v.trim() : '');
        const res = safeCall(() => compareSessions(cleanId(args.session_a), cleanId(args.session_b)));
        sendResult(id, {
          content: [{ type: 'text', text: res?.ok ? `Compared ${res.a?.title} vs ${res.b?.title}` : (res?.warning || 'Comparison failed') }],
          structuredContent: res,
        });
        return;
      }

      if (name === 'save_session_note') {
        const cid = typeof args.conversation_id === 'string' ? args.conversation_id.trim() : '';
        const res = safeCall(() => saveSessionNote(cid, {
          starred: args.starred,
          tags: args.tags,
          note: args.note,
        }));
        sendResult(id, {
          content: [{ type: 'text', text: res?.ok ? `Saved note for ${cid}` : (res?.warning || 'Failed to save note') }],
          structuredContent: res,
        });
        return;
      }

      if (name === 'get_session_notes') {
        const res = safeCall(() => ({
          ok: true,
          items: listNotedSessions({
            starredOnly: Boolean(args.starred_only),
            tag: typeof args.tag === 'string' ? args.tag : '',
          }),
        }));
        sendResult(id, {
          content: [{ type: 'text', text: `Loaded ${res?.items?.length || 0} noted sessions.` }],
          structuredContent: res,
        });
        return;
      }

      if (name === 'check_update') {
        const res = await checkUpdate();
        sendResult(id, {
          content: [{ type: 'text', text: res.ok ? (res.has_update ? `发现新版本 v${res.latest_version}` : `已是最新版 v${res.current_version}`) : (res.error || '检查更新失败') }],
          structuredContent: res,
        });
        return;
      }

      if (name === 'apply_update') {
        const res = await applyUpdate({ force: Boolean(args.force) });
        sendResult(id, {
          content: [{ type: 'text', text: res.ok ? (res.message || '更新完成') : (res.error || '更新失败') }],
          structuredContent: res,
        });
        return;
      }

      if (name === 'get_session_detail') {
        const rawSession = typeof args.session === 'string' ? args.session.trim() : '';
        const selectedSession = rawSession && /^[a-zA-Z0-9_.:-]{4,140}$/.test(rawSession) ? rawSession : '';
        const limit = Number.isFinite(Number(args.limit)) ? Math.max(20, Math.min(200, Math.floor(Number(args.limit)))) : 120;
        const viewMode = args.view === 'full' ? 'full' : 'window';
        const ctxLimit = Number.isFinite(Number(args.ctx_limit)) ? Math.max(10_000, Math.min(2_000_000, Math.floor(Number(args.ctx_limit)))) : 512_000;
        const data = buildGuardedSessionDetail({ selectedSession, limit, viewMode, ctxLimit });
        sendResult(id, {
          content: [{ type: 'text', text: `Loaded session ${data?.session?.title || selectedSession}` }],
          structuredContent: data,
        });
        return;
      }

      sendError(id, -32601, `Unknown tool: ${name}`);
      return;
    }

    sendError(id, -32601, `Method not found: ${method}`);
  } catch (err) {
    sendError(id, -32603, err?.message || String(err));
  }
}

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on('line', (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  let req;
  try {
    req = JSON.parse(trimmed);
  } catch (err) {
    process.stderr.write(`[agy-context-mcp] invalid JSON: ${err.message}\n`);
    return;
  }
  handleRequest(req);
});
