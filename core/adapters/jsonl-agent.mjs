/**
 * AGY Context — Read-Only Multi-Agent JSONL Telemetry Parser & Discovery Adapter.
 * Supports local Codex CLI (`~/.codex/sessions`) & Claude Code (`~/.claude/projects`).
 * Strictly read-only, zero external dependencies, mtime-cached.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { estimateCacheSavingsUsd, estimateCostUsd } from '../pricing.mjs';

const MAX_FILE_BYTES = 12 * 1024 * 1024;
const parseCache = new Map();
const MAX_PARSE_CACHE = 256;

function cacheSet(key, val) {
  if (parseCache.has(key)) parseCache.delete(key);
  parseCache.set(key, val);
  if (parseCache.size > MAX_PARSE_CACHE) {
    parseCache.delete(parseCache.keys().next().value);
  }
}

function collectJsonlFiles(dir, { maxDepth = 4, maxFiles = 120 } = {}) {
  const found = [];
  function walk(cur, depth) {
    if (found.length >= maxFiles || depth > maxDepth) return;
    let entries;
    try {
      entries = fs.readdirSync(cur, { withFileTypes: true });
    } catch {
      return;
    }
    for (const ent of entries) {
      if (found.length >= maxFiles) return;
      const full = path.join(cur, ent.name);
      if (ent.isFile() && ent.name.endsWith('.jsonl')) {
        try {
          const st = fs.statSync(full);
          if (st.size > 0 && st.size <= MAX_FILE_BYTES) {
            found.push({ path: full, mtimeMs: st.mtimeMs, size: st.size });
          }
        } catch {}
      } else if (ent.isDirectory() && !ent.name.startsWith('.')) {
        walk(full, depth + 1);
      }
    }
  }
  if (fs.existsSync(dir)) walk(dir, 0);
  return found.sort((a, b) => b.mtimeMs - a.mtimeMs);
}

function toTsSec(raw, fallbackSec) {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return raw > 1e12 ? raw / 1000 : raw;
  }
  if (typeof raw === 'string' && raw) {
    const ms = Date.parse(raw);
    if (Number.isFinite(ms)) return ms / 1000;
  }
  return fallbackSec;
}

function workspaceFromCwd(cwd) {
  if (!cwd || typeof cwd !== 'string') return 'default';
  const norm = cwd.replace(/\\/g, '/').replace(/\/+$/, '');
  const parts = norm.split('/').filter(Boolean);
  return parts.length ? parts[parts.length - 1] : 'default';
}

function extractTextSnippet(content) {
  if (typeof content === 'string') return content.replace(/\s+/g, ' ').trim();
  if (Array.isArray(content)) {
    for (const part of content) {
      if (typeof part === 'string' && part.trim()) return part.replace(/\s+/g, ' ').trim();
      if (part && typeof part === 'object') {
        const t = part.text || part.input_text || part.output_text || '';
        if (typeof t === 'string' && t.trim()) return t.replace(/\s+/g, ' ').trim();
      }
    }
  }
  return '';
}

function dateKeyFromSec(tsSec) {
  const d = new Date(tsSec * 1000);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function parseJsonlSessionFile(filePath, sourceId = 'jsonl', statOverride = null) {
  let st = statOverride;
  if (!st) {
    try { st = fs.statSync(filePath); } catch { return null; }
  }
  if (!st || st.size <= 0 || st.size > MAX_FILE_BYTES) return null;

  const cacheKey = `${sourceId}|${filePath}|${st.size}|${Math.round(st.mtimeMs)}`;
  if (parseCache.has(cacheKey)) return parseCache.get(cacheKey);

  let raw;
  try { raw = fs.readFileSync(filePath, 'utf8'); } catch { return null; }

  const mtimeSec = st.mtimeMs / 1000;
  let sessionId = path.basename(filePath, '.jsonl');
  let cwd = '';
  let model = '';
  let title = '';
  let firstTs = mtimeSec;
  let lastTs = mtimeSec;
  let turns = 0;
  let toolCalls = 0;
  let totalSec = 0;
  let contextWindow = 200_000;
  let activeContext = 0;

  // Codex cumulative totals vs Claude per-turn additive totals
  let codexTotal = null;
  let claudeIn = 0;
  let claudeCacheRead = 0;
  let claudeOut = 0;
  const toolMap = new Map();
  const searchEntries = [];

  const lines = raw.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const ln = lines[i];
    if (!ln || ln[0] !== '{') continue;
    let obj;
    try { obj = JSON.parse(ln); } catch { continue; }

    const ts = toTsSec(obj.timestamp, mtimeSec);
    if (ts < firstTs) firstTs = ts;
    if (ts > lastTs) lastTs = ts;

    // --- Codex CLI format ---
    if (obj.type === 'session_meta' && obj.payload) {
      const p = obj.payload;
      if (p.session_id || p.id) sessionId = String(p.session_id || p.id);
      if (p.cwd) cwd = String(p.cwd);
      if (Number(p.context_window) > 0) contextWindow = Number(p.context_window);
      continue;
    }
    if (obj.type === 'turn_context' && obj.payload) {
      if (obj.payload.model) model = String(obj.payload.model);
      if (obj.payload.cwd && !cwd) cwd = String(obj.payload.cwd);
      continue;
    }
    if (obj.type === 'event_msg' && obj.payload) {
      const p = obj.payload;
      if (p.type === 'token_count' && p.info) {
        if (Number(p.info.model_context_window) > 0) contextWindow = Number(p.info.model_context_window);
        if (p.info.total_token_usage) codexTotal = p.info.total_token_usage;
        if (p.info.last_token_usage) {
          const lt = p.info.last_token_usage;
          const ctx = Number(lt.input_tokens || 0) + Number(lt.cached_input_tokens || 0);
          if (ctx > 0) activeContext = ctx;
        }
      } else if (p.type === 'task_complete') {
        turns++;
        if (Number(p.duration_ms) > 0) totalSec += Number(p.duration_ms) / 1000;
      }
      continue;
    }
    if (obj.type === 'response_item' && obj.payload) {
      const p = obj.payload;
      if (p.type === 'message' && p.role === 'user') {
        const txt = extractTextSnippet(p.content);
        if (txt && !txt.startsWith('<environment_context') && !txt.startsWith('# AGENTS.md')) {
          if (!title) title = txt.slice(0, 72);
          if (searchEntries.length < 25) {
            searchEntries.push({ idx: i + 1, kind: 'user', summary: txt.slice(0, 160), snippet: txt.slice(0, 220), created_ts: ts });
          }
        }
      } else if (p.type === 'custom_tool_call' || p.type === 'function_call') {
        toolCalls++;
        const tname = String(p.name || 'tool');
        toolMap.set(tname, (toolMap.get(tname) || 0) + 1);
      }
      continue;
    }

    // --- Claude Code format ---
    if (obj.sessionId && typeof obj.sessionId === 'string') sessionId = obj.sessionId;
    if (obj.cwd && !cwd) cwd = String(obj.cwd);
    if (obj.type === 'user' && obj.message) {
      const txt = extractTextSnippet(obj.message.content);
      if (txt && !title) title = txt.slice(0, 72);
      if (txt && searchEntries.length < 25) {
        searchEntries.push({ idx: i + 1, kind: 'user', summary: txt.slice(0, 160), snippet: txt.slice(0, 220), created_ts: ts });
      }
    } else if (obj.type === 'assistant' && obj.message) {
      turns++;
      if (obj.message.model) model = String(obj.message.model);
      const u = obj.message.usage;
      if (u && typeof u === 'object') {
        const inp = Number(u.input_tokens || 0) + Number(u.cache_creation_input_tokens || 0);
        const cr = Number(u.cache_read_input_tokens || 0);
        const out = Number(u.output_tokens || 0);
        claudeIn += inp;
        claudeCacheRead += cr;
        claudeOut += out;
        if (inp + cr > 0) activeContext = inp + cr;
      }
      if (Array.isArray(obj.message.content)) {
        for (const blk of obj.message.content) {
          if (blk && blk.type === 'tool_use') {
            toolCalls++;
            const tname = String(blk.name || 'tool');
            toolMap.set(tname, (toolMap.get(tname) || 0) + 1);
          }
        }
      }
    }
  }

  let inputTokens = claudeIn;
  let cacheReadTokens = claudeCacheRead;
  let outputTokens = claudeOut;
  if (codexTotal) {
    const rawIn = Number(codexTotal.input_tokens || 0);
    const cached = Number(codexTotal.cached_input_tokens || 0);
    // In Codex telemetry, input_tokens typically includes cached_input_tokens
    cacheReadTokens = Math.max(0, cached);
    inputTokens = Math.max(0, rawIn >= cached ? rawIn - cached : rawIn);
    outputTokens = Math.max(0, Number(codexTotal.output_tokens || 0));
  }

  const totalTokens = inputTokens + cacheReadTokens + outputTokens;
  if (totalTokens === 0 && turns === 0 && toolCalls === 0) {
    cacheSet(cacheKey, null);
    return null;
  }

  const effModel = model || (sourceId === 'codex' ? 'gpt-5-codex' : sourceId === 'claude-code' ? 'claude-sonnet' : 'unknown');
  const cacheDenom = inputTokens + cacheReadTokens;
  const cacheHitRate = cacheDenom > 0 ? Math.round((cacheReadTokens / cacheDenom) * 10000) / 10000 : 0;
  const costUsd = Math.round(estimateCostUsd(inputTokens, cacheReadTokens, outputTokens, effModel) * 100) / 100;
  const savedUsd = Math.round(estimateCacheSavingsUsd(cacheReadTokens, effModel) * 100) / 100;
  const isRunning = (Date.now() / 1000 - lastTs) <= 90;

  const parsed = {
    conversation_id: `${sourceId}:${sessionId}`,
    raw_id: sessionId,
    source: sourceId,
    title: title || `[${sourceId}] ${sessionId.slice(0, 12)}`,
    workspace: workspaceFromCwd(cwd),
    model: effModel,
    is_running: isRunning,
    step_count: Math.max(turns + toolCalls, 1),
    turns: Math.max(turns, 1),
    turn_count: Math.max(turns, 1),
    tool_calls: toolCalls,
    total_tokens: totalTokens,
    input_tokens: inputTokens,
    cache_read_tokens: cacheReadTokens,
    output_tokens: outputTokens,
    cache_hit_rate: cacheHitRate,
    active_context_tokens: activeContext,
    usage_pct_512: contextWindow > 0 ? Math.round((activeContext / contextWindow) * 1000) / 10 : 0,
    estimated_cost_usd: costUsd,
    estimated_cache_savings_usd: savedUsd,
    duration_sec: Math.round(totalSec * 10) / 10,
    failure_count: 0,
    created_ts: firstTs,
    updated_ts: lastTs,
    date_key: dateKeyFromSec(lastTs),
    top_tools: Array.from(toolMap.entries()).sort((a, b) => b[1] - a[1]).slice(0, 8),
    _search_entries: searchEntries,
  };

  cacheSet(cacheKey, parsed);
  return parsed;
}

export function createJsonlAgentAdapter({ id, name, rootDir }) {
  return {
    id,
    name,
    kind: 'jsonl-ro',
    primary: false,
    detect() {
      const files = collectJsonlFiles(rootDir, { maxFiles: 200 });
      return {
        available: files.length > 0,
        rootPath: rootDir,
        sessionCount: files.length,
        note: files.length > 0 ? `Read-only JSONL parser active (${files.length} files)` : 'Not detected on this machine',
      };
    },
    listSessions({ cutoffSec = 0, limit = 80 } = {}) {
      const files = collectJsonlFiles(rootDir, { maxFiles: Math.max(limit * 2, 120) });
      const out = [];
      for (const f of files) {
        if (cutoffSec > 0 && (f.mtimeMs / 1000) < cutoffSec) continue;
        const parsed = parseJsonlSessionFile(f.path, id, f);
        if (parsed) {
          out.push(parsed);
          if (out.length >= limit) break;
        }
      }
      return out;
    },
  };
}

export function createDefaultExternalAdapters(homeDir = os.homedir()) {
  return [
    createJsonlAgentAdapter({
      id: 'claude-code',
      name: 'Claude Code (JSONL)',
      rootDir: path.join(homeDir, '.claude', 'projects'),
    }),
    createJsonlAgentAdapter({
      id: 'codex',
      name: 'OpenAI Codex CLI (JSONL)',
      rootDir: path.join(homeDir, '.codex', 'sessions'),
    }),
  ];
}
