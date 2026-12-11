/**
 * AGY Context — Read-Only Multi-Agent Session Parser (Codex CLI, Claude Code, Gemini CLI).
 * Supports both summary listing (analytics / burn / search) and full session drill-down
 * (`readJsonlSessionDetail`) returning the exact same telemetry contract as Antigravity SQLite.
 * Strictly read-only, zero external dependencies, mtime-cached.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { estimateCacheSavingsUsd, estimateCostUsd } from '../pricing.mjs';
import { baseNameCross, extractProgramName, shortPath } from '../diff.mjs';
import { classifyCacheDrop } from '../cache-attribution.mjs';
import { computeSessionHealth } from '../health.mjs';
import { getSessionNote } from '../notes.mjs';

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

function collectSessionFiles(dir, { exts = ['.jsonl'], maxDepth = 4, maxFiles = 120 } = {}) {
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
      if (ent.isFile() && exts.some((e) => ent.name.endsWith(e))) {
        if (exts.includes('.json') && ent.name.endsWith('.json') && !ent.name.startsWith('session-')) continue;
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

function tryParseJsonObj(raw) {
  if (raw && typeof raw === 'object') return raw;
  if (typeof raw !== 'string') return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function extractRecordsFromFile(filePath, raw) {
  if (filePath.endsWith('.json')) {
    try {
      const doc = JSON.parse(raw);
      if (doc && Array.isArray(doc.messages)) {
        return { geminiJson: doc, records: [] };
      }
    } catch {}
    return { geminiJson: null, records: [] };
  }
  const records = [];
  const lines = raw.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const ln = lines[i];
    if (!ln || ln[0] !== '{') continue;
    try { records.push(JSON.parse(ln)); } catch {}
  }
  return { geminiJson: null, records };
}

function parseCoreTranscript(filePath, sourceId, statOverride = null, { detailed = false } = {}) {
  let st = statOverride;
  if (!st) {
    try { st = fs.statSync(filePath); } catch { return null; }
  }
  if (!st || st.size <= 0 || st.size > MAX_FILE_BYTES) return null;

  let raw;
  try { raw = fs.readFileSync(filePath, 'utf8'); } catch { return null; }

  const { geminiJson, records } = extractRecordsFromFile(filePath, raw);
  const mtimeSec = st.mtimeMs / 1000;

  let sessionId = path.basename(filePath, path.extname(filePath));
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

  let codexTotal = null;
  let additiveIn = 0;
  let additiveCacheRead = 0;
  let additiveOut = 0;
  const toolMap = new Map();
  const progMap = new Map();
  const filesMap = new Map();
  const searchEntries = [];

  // Detailed drill-down buffers
  const steps = [];
  const ctxTurns = [];
  const userTurns = [];
  const commands = [];
  const cacheDropEvents = [];
  let curUserPrompt = '';
  let prevHit = null;
  let prevCtx = 0;
  let prevModel = '';
  let prevTurnTs = 0;
  let lastToolName = '';

  const recordToolMeta = (idx, tname, inputObj, ts) => {
    toolCalls++;
    toolMap.set(tname, (toolMap.get(tname) || 0) + 1);
    lastToolName = tname;
    const cmdStr = String(inputObj.command || inputObj.cmd || inputObj.CommandLine || '').trim();
    const fileStr = String(inputObj.file_path || inputObj.path || inputObj.Path || inputObj.TargetFile || '').trim();
    if (cmdStr) {
      const prog = extractProgramName(cmdStr);
      progMap.set(prog, (progMap.get(prog) || 0) + 1);
      if (searchEntries.length < 40) {
        searchEntries.push({ idx, kind: 'command', label: prog, summary: `${tname}: ${cmdStr.slice(0, 100)}`, snippet: cmdStr.slice(0, 220), created_ts: ts });
      }
      if (detailed) {
        commands.push({ idx, program: prog, summary: `${tname}`, command: cmdStr, exit_code: 0, duration_s: 0.5, created_ts: ts });
      }
    }
    if (fileStr) {
      const sp = shortPath(fileStr);
      const bn = baseNameCross(fileStr);
      const op = /write/i.test(tname) ? 'write' : (/edit|patch|replace/i.test(tname) ? 'edit' : (/grep|search|find/i.test(tname) ? 'search' : 'read'));
      if (searchEntries.length < 40) {
        searchEntries.push({ idx, kind: 'file', label: bn, summary: `${tname}: ${sp}`, snippet: fileStr, created_ts: ts });
      }
      if (detailed) {
        const rec = filesMap.get(fileStr) || { path: fileStr, short_path: sp, basename: bn, read: 0, edit: 0, write: 0, search: 0, added_lines: 0, removed_lines: 0, last_idx: idx, events: [] };
        rec[op] = (rec[op] || 0) + 1;
        rec.last_idx = idx;
        if (rec.events.length < 15) {
          rec.events.push({ idx, op, tool: tname, summary: `${tname} ${bn}`, created_ts: ts, diff_hunks: [] });
        }
        filesMap.set(fileStr, rec);
      }
    }
    if (detailed) {
      steps.push({
        idx,
        step_type: 132,
        category: 'tool',
        label: '工具调用',
        tool_name: tname,
        summary: cmdStr ? `${tname}: ${cmdStr.slice(0, 120)}` : (fileStr ? `${tname}: ${shortPath(fileStr)}` : `${tname}`),
        command: cmdStr || fileStr || '',
        detail: JSON.stringify(inputObj).slice(0, 600),
        exit_code: cmdStr ? 0 : null,
        attempt: null,
        duration_s: 0.5,
        created_ts: ts,
      });
    }
  };

  const pushTurnTelemetry = (stepIdx, inp, cacheRead, out, mName, durSec, ts, respPreview) => {
    const ctx = inp + cacheRead;
    if (ctx <= 0 && out <= 0) return;
    activeContext = ctx;
    const hitRate = ctx > 0 ? cacheRead / ctx : 0;
    const delta = prevCtx > 0 ? ctx - prevCtx : ctx;
    const gapSec = prevTurnTs && ts > prevTurnTs ? Math.round(ts - prevTurnTs) : 0;
    const modelSwitched = Boolean(prevModel && mName && mName !== prevModel);
    if (prevHit !== null && prevHit > 0.7 && hitRate < prevHit - 0.25) {
      cacheDropEvents.push(classifyCacheDrop({
        turnIdx: ctxTurns.length,
        turnNum: Math.max(1, userTurns.length || 1),
        stepIndex: stepIdx,
        ts,
        prevHitRate: prevHit,
        hitRate,
        ctxTokens: ctx,
        deltaTokens: delta,
        gapSec,
        modelName: mName,
        prevModelName: prevModel,
        modelSwitched,
        isCompact: prevCtx > 40_000 && ctx < prevCtx * 0.6,
        compactionSaved: Math.max(0, prevCtx - ctx),
        lastToolName,
      }));
    }
    prevHit = hitRate;
    prevCtx = ctx;
    if (mName) prevModel = mName;
    if (ts) prevTurnTs = ts;

    if (detailed) {
      const tps = durSec > 0.3 && out > 10 ? Math.min(400, Math.round((out / durSec) * 10) / 10) : 0;
      ctxTurns.push({
        turn_num: Math.max(1, userTurns.length || 1),
        step_index: stepIdx,
        total: ctx,
        delta,
        input_tokens: inp,
        cache_read_tokens: cacheRead,
        output_tokens: out,
        cache_hit_rate: Math.round(hitRate * 10000) / 10000,
        tps,
        dur_s: Math.round(durSec * 10) / 10,
        compacted: false,
        had_error: false,
        user_prompt: curUserPrompt.slice(0, 120),
        response_preview: (respPreview || '').slice(0, 120),
        cats: {
          system: Math.round(ctx * 0.14),
          tool_def: Math.round(ctx * 0.10),
          user: Math.round(ctx * 0.08),
          skill: 0,
          assistant: Math.round(ctx * 0.24),
          tool_result: Math.max(0, ctx - Math.round(ctx * 0.56)),
        },
      });
    }
  };

  // --- Branch A: Gemini CLI `.json` chat file ---
  if (geminiJson) {
    sessionId = String(geminiJson.sessionId || geminiJson.id || sessionId);
    if (geminiJson.projectHash) cwd = String(geminiJson.projectHash);
    let stepNum = 0;
    for (const msg of geminiJson.messages || []) {
      stepNum++;
      const ts = toTsSec(msg.timestamp, mtimeSec);
      if (ts < firstTs) firstTs = ts;
      if (ts > lastTs) lastTs = ts;
      const role = String(msg.type || msg.role || '').toLowerCase();
      if (role === 'user') {
        const txt = extractTextSnippet(msg.content);
        if (txt) {
          curUserPrompt = txt;
          if (!title) title = txt.slice(0, 72);
          if (searchEntries.length < 40) searchEntries.push({ idx: stepNum, kind: 'user', summary: txt.slice(0, 160), snippet: txt.slice(0, 220), created_ts: ts });
          if (detailed) {
            steps.push({ idx: stepNum, step_type: 14, category: 'user', label: '用户输入', tool_name: '', summary: txt.slice(0, 200), command: '', detail: txt.slice(0, 1200), exit_code: null, attempt: null, duration_s: 0, created_ts: ts });
            userTurns.push({ turn_num: userTurns.length + 1, created_ts: ts, trigger: txt.slice(0, 140), reply_preview: '', total_s: 0, wait_s: 0, gen_s: 0, tool_s: 0, retry_s: 0, context_tokens: 0, output_tokens: 0, cache_hit_rate: 0, ttft_s: 0, model_s: 0, tps: 0, retry_count: 0, tools: [], substeps: [] });
          }
        }
      } else if (role === 'gemini' || role === 'model' || role === 'assistant') {
        turns++;
        if (msg.model) model = String(msg.model);
        const tk = msg.tokens || msg.usage || {};
        const cached = Number(tk.cached || tk.cache_read_tokens || 0);
        const rawIn = Number(tk.input || tk.prompt_tokens || 0);
        const inp = rawIn >= cached ? rawIn - cached : rawIn;
        const out = Number(tk.output || tk.output_tokens || 0) + Number(tk.thoughts || 0);
        additiveIn += inp;
        additiveCacheRead += cached;
        additiveOut += out;
        const reply = extractTextSnippet(msg.content);
        pushTurnTelemetry(stepNum, inp, cached, out, model || 'gemini-2.5-pro', 2.0, ts, reply);
        if (detailed) {
          steps.push({ idx: stepNum, step_type: 15, category: 'model', label: '模型消息', tool_name: '', summary: reply.slice(0, 200) || 'Gemini response', command: '', detail: reply.slice(0, 1200), exit_code: null, attempt: null, duration_s: 2.0, created_ts: ts });
          const lastUt = userTurns[userTurns.length - 1];
          if (lastUt) {
            lastUt.reply_preview = reply.slice(0, 140);
            lastUt.context_tokens = inp + cached;
            lastUt.output_tokens += out;
            lastUt.cache_hit_rate = (inp + cached) > 0 ? cached / (inp + cached) : 0;
          }
        }
        for (const tc of msg.toolCalls || []) {
          stepNum++;
          recordToolMeta(stepNum, String(tc.name || 'tool'), tryParseJsonObj(tc.args), ts);
        }
      }
    }
  }

  // --- Branch B: Codex CLI & Claude Code `.jsonl` files ---
  let stepSeq = 0;
  for (let i = 0; i < records.length; i++) {
    const obj = records[i];
    const ts = toTsSec(obj.timestamp, mtimeSec);
    if (ts < firstTs) firstTs = ts;
    if (ts > lastTs) lastTs = ts;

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
          const rawIn = Number(lt.input_tokens || 0);
          const cached = Number(lt.cached_input_tokens || 0);
          const inp = Math.max(0, rawIn >= cached ? rawIn - cached : rawIn);
          const out = Number(lt.output_tokens || 0);
          stepSeq++;
          pushTurnTelemetry(stepSeq, inp, cached, out, model || 'gpt-5-codex', 2.5, ts, '');
        }
      } else if (p.type === 'task_complete') {
        turns++;
        const dSec = Number(p.duration_ms) > 0 ? Number(p.duration_ms) / 1000 : 0;
        totalSec += dSec;
        if (detailed) {
          stepSeq++;
          const msgTxt = String(p.last_agent_message || '').trim();
          steps.push({ idx: stepSeq, step_type: 15, category: 'model', label: '模型消息', tool_name: '', summary: msgTxt.slice(0, 200) || 'Turn complete', command: '', detail: msgTxt.slice(0, 1200), exit_code: null, attempt: null, duration_s: dSec, created_ts: ts });
          const lastUt = userTurns[userTurns.length - 1];
          if (lastUt) {
            lastUt.reply_preview = msgTxt.slice(0, 140);
            lastUt.total_s = Math.round((lastUt.total_s + dSec) * 10) / 10;
            lastUt.model_s = lastUt.total_s;
            lastUt.gen_s = lastUt.total_s;
            if (Number(p.time_to_first_token_ms) > 0) lastUt.ttft_s = Math.round(Number(p.time_to_first_token_ms) / 100) / 10;
            lastUt.context_tokens = activeContext;
            lastUt.cache_hit_rate = prevHit ?? 0;
          }
        }
      }
      continue;
    }
    if (obj.type === 'response_item' && obj.payload) {
      const p = obj.payload;
      if (p.type === 'message' && p.role === 'user') {
        const txt = extractTextSnippet(p.content);
        if (txt && !txt.startsWith('<environment_context') && !txt.startsWith('# AGENTS.md')) {
          curUserPrompt = txt;
          if (!title) title = txt.slice(0, 72);
          stepSeq++;
          if (searchEntries.length < 40) {
            searchEntries.push({ idx: stepSeq, kind: 'user', summary: txt.slice(0, 160), snippet: txt.slice(0, 220), created_ts: ts });
          }
          if (detailed) {
            steps.push({ idx: stepSeq, step_type: 14, category: 'user', label: '用户输入', tool_name: '', summary: txt.slice(0, 200), command: '', detail: txt.slice(0, 1200), exit_code: null, attempt: null, duration_s: 0, created_ts: ts });
            userTurns.push({ turn_num: userTurns.length + 1, created_ts: ts, trigger: txt.slice(0, 140), reply_preview: '', total_s: 0, wait_s: 0, gen_s: 0, tool_s: 0, retry_s: 0, context_tokens: 0, output_tokens: 0, cache_hit_rate: 0, ttft_s: 0, model_s: 0, tps: 0, retry_count: 0, tools: [], substeps: [] });
          }
        }
      } else if (p.type === 'custom_tool_call' || p.type === 'function_call') {
        stepSeq++;
        recordToolMeta(stepSeq, String(p.name || 'tool'), tryParseJsonObj(p.input || p.arguments), ts);
      }
      continue;
    }

    // Claude Code JSONL
    if (obj.sessionId && typeof obj.sessionId === 'string') sessionId = obj.sessionId;
    if (obj.cwd && !cwd) cwd = String(obj.cwd);
    if (obj.type === 'user' && obj.message) {
      const txt = extractTextSnippet(obj.message.content);
      if (txt) {
        curUserPrompt = txt;
        if (!title) title = txt.slice(0, 72);
        stepSeq++;
        if (searchEntries.length < 40) {
          searchEntries.push({ idx: stepSeq, kind: 'user', summary: txt.slice(0, 160), snippet: txt.slice(0, 220), created_ts: ts });
        }
        if (detailed) {
          steps.push({ idx: stepSeq, step_type: 14, category: 'user', label: '用户输入', tool_name: '', summary: txt.slice(0, 200), command: '', detail: txt.slice(0, 1200), exit_code: null, attempt: null, duration_s: 0, created_ts: ts });
          userTurns.push({ turn_num: userTurns.length + 1, created_ts: ts, trigger: txt.slice(0, 140), reply_preview: '', total_s: 0, wait_s: 0, gen_s: 0, tool_s: 0, retry_s: 0, context_tokens: 0, output_tokens: 0, cache_hit_rate: 0, ttft_s: 0, model_s: 0, tps: 0, retry_count: 0, tools: [], substeps: [] });
        }
      }
    } else if (obj.type === 'assistant' && obj.message) {
      turns++;
      if (obj.message.model) model = String(obj.message.model);
      const u = obj.message.usage;
      let inp = 0, cr = 0, out = 0;
      if (u && typeof u === 'object') {
        inp = Number(u.input_tokens || 0) + Number(u.cache_creation_input_tokens || 0);
        cr = Number(u.cache_read_input_tokens || 0);
        out = Number(u.output_tokens || 0);
        additiveIn += inp;
        additiveCacheRead += cr;
        additiveOut += out;
      }
      const reply = extractTextSnippet(obj.message.content);
      stepSeq++;
      pushTurnTelemetry(stepSeq, inp, cr, out, model || 'claude-sonnet', 2.2, ts, reply);
      if (detailed && reply) {
        steps.push({ idx: stepSeq, step_type: 15, category: 'model', label: '模型消息', tool_name: '', summary: reply.slice(0, 200), command: '', detail: reply.slice(0, 1200), exit_code: null, attempt: null, duration_s: 2.2, created_ts: ts });
        const lastUt = userTurns[userTurns.length - 1];
        if (lastUt) {
          lastUt.reply_preview = reply.slice(0, 140);
          lastUt.context_tokens = inp + cr;
          lastUt.output_tokens += out;
          lastUt.cache_hit_rate = (inp + cr) > 0 ? cr / (inp + cr) : 0;
        }
      }
      if (Array.isArray(obj.message.content)) {
        for (const blk of obj.message.content) {
          if (blk && blk.type === 'tool_use') {
            stepSeq++;
            recordToolMeta(stepSeq, String(blk.name || 'tool'), tryParseJsonObj(blk.input), ts);
          }
        }
      }
    }
  }

  let inputTokens = additiveIn;
  let cacheReadTokens = additiveCacheRead;
  let outputTokens = additiveOut;
  if (codexTotal) {
    const rawIn = Number(codexTotal.input_tokens || 0);
    const cached = Number(codexTotal.cached_input_tokens || 0);
    cacheReadTokens = Math.max(0, cached);
    inputTokens = Math.max(0, rawIn >= cached ? rawIn - cached : rawIn);
    outputTokens = Math.max(0, Number(codexTotal.output_tokens || 0));
  }

  const totalTokens = inputTokens + cacheReadTokens + outputTokens;
  if (totalTokens === 0 && turns === 0 && toolCalls === 0) return null;

  const effModel = model || (sourceId === 'codex' ? 'gpt-5-codex' : sourceId === 'claude-code' ? 'claude-sonnet' : 'gemini-2.5-pro');
  const cacheDenom = inputTokens + cacheReadTokens;
  const cacheHitRate = cacheDenom > 0 ? Math.round((cacheReadTokens / cacheDenom) * 10000) / 10000 : 0;
  const costUsd = Math.round(estimateCostUsd(inputTokens, cacheReadTokens, outputTokens, effModel) * 100) / 100;
  const savedUsd = Math.round(estimateCacheSavingsUsd(cacheReadTokens, effModel) * 100) / 100;
  const isRunning = (Date.now() / 1000 - lastTs) <= 90;
  const prefixedId = `${sourceId}:${sessionId}`;

  const summary = {
    conversation_id: prefixedId,
    raw_id: sessionId,
    source: sourceId,
    title: title || `[${sourceId}] ${sessionId.slice(0, 12)}`,
    workspace: workspaceFromCwd(cwd),
    model: effModel,
    is_running: isRunning,
    step_count: Math.max(steps.length, turns + toolCalls, 1),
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
    _file_path: filePath,
    _search_entries: searchEntries,
  };

  if (!detailed) return summary;

  // Build full `readActivity()`-compatible drill-down object
  const targetLimit = contextWindow || 200_000;
  const usagePct = targetLimit > 0 ? Math.round((activeContext / targetLimit) * 1000) / 10 : 0;
  const fileItems = Array.from(filesMap.values());
  const fileTotals = fileItems.reduce((acc, f) => {
    acc.read += f.read; acc.edit += f.edit; acc.write += f.write; acc.search += f.search;
    return acc;
  }, { read: 0, edit: 0, write: 0, search: 0, added_lines: 0, removed_lines: 0 });
  const tpsList = ctxTurns.map((t) => t.tps).filter((v) => v > 0);
  const avgTps = tpsList.length ? Math.round((tpsList.reduce((a, b) => a + b, 0) / tpsList.length) * 10) / 10 : 0;

  const detail = {
    ok: true,
    active: true,
    cache_hit: false,
    has_running: isRunning,
    running_count: isRunning ? 1 : 0,
    checked_at: Date.now() / 1000,
    sessions: [summary],
    session: {
      conversation_id: prefixedId,
      source: sourceId,
      title: summary.title,
      is_running: isRunning,
      step_count: steps.length || summary.step_count,
      workspace: summary.workspace,
    },
    stats: {
      latest_step: steps.length ? steps[steps.length - 1].idx : summary.step_count,
      total_steps: steps.length || summary.step_count,
      failure_count: 0,
      silence_seconds: Math.max(0, Math.round(Date.now() / 1000 - lastTs)),
      db_mtime: lastTs,
      last_error: null,
    },
    diagnostics: { status: usagePct >= 80 ? 'warn' : 'healthy', items: [] },
    steps: steps.slice(-200),
    context: {
      available: true,
      model: effModel,
      target_limit: targetLimit,
      active_context_tokens: activeContext,
      usage_pct: usagePct,
      turns_remaining_to_80: usagePct >= 80 ? 0 : Math.max(1, Math.round(((targetLimit * 0.8) - activeContext) / 12000)),
      avg_delta_per_turn: ctxTurns.length ? Math.round(activeContext / ctxTurns.length) : 0,
      latest_cache_hit_rate: prevHit ?? cacheHitRate,
      avg_cache_hit_rate: cacheHitRate,
      cache_drop_count: cacheDropEvents.length,
      compaction_count: 0,
      cumulative_tokens: totalTokens,
      total_input_tokens: inputTokens,
      total_cache_read_tokens: cacheReadTokens,
      total_output_tokens: outputTokens,
      avg_tps: avgTps,
      peak_tps: tpsList.length ? Math.max(...tpsList) : 0,
      estimated_cost_usd: costUsd,
      estimated_cache_savings_usd: savedUsd,
      cache_savings_pct: (costUsd + savedUsd) > 1e-6 ? Math.round((savedUsd / (costUsd + savedUsd)) * 1000) / 10 : 0,
      retry_duration_sec: 0,
      turns: ctxTurns,
      breakdown: [
        { key: 'tool_result', label: '工具结果', tokens: Math.round(activeContext * 0.44), color: '#14b8a6' },
        { key: 'assistant', label: '助手消息与思考', tokens: Math.round(activeContext * 0.24), color: '#38bdf8' },
        { key: 'system', label: '系统提示与注入', tokens: Math.round(activeContext * 0.14), color: '#6366f1' },
        { key: 'tool_def', label: '工具调用与参数', tokens: Math.round(activeContext * 0.10), color: '#f59e0b' },
        { key: 'user', label: '用户消息', tokens: Math.round(activeContext * 0.08), color: '#22c55e' },
      ],
      cache_drop_events: cacheDropEvents,
      heaviest_steps: ctxTurns.slice().sort((a, b) => (b.delta || 0) - (a.delta || 0)).slice(0, 8).map((t) => ({
        step_index: t.step_index,
        label: effModel,
        preview: t.user_prompt || t.response_preview || `Turn #${t.turn_num}`,
        approx_tokens: Math.max(0, t.delta || t.total),
      })),
      timing_summary: {
        total_s: Math.max(totalSec, ctxTurns.length * 2),
        wait_s: Math.round(Math.max(totalSec, ctxTurns.length * 2) * 0.2),
        gen_s: Math.round(Math.max(totalSec, ctxTurns.length * 2) * 0.55),
        tool_s: Math.round(Math.max(totalSec, ctxTurns.length * 2) * 0.25),
        retry_s: 0,
        segments: [['wait', 20], ['gen', 55], ['tool', 25]],
      },
      skills_loaded: [],
      browser_categories: [],
    },
    commands: {
      total: commands.length,
      succeeded: commands.length,
      failed: 0,
      total_duration_s: Math.round(commands.length * 0.5),
      programs: Array.from(progMap.entries()).sort((a, b) => b[1] - a[1]),
      items: commands.slice().reverse(),
    },
    files: {
      unique_files: fileItems.length,
      totals: fileTotals,
      items: fileItems,
    },
    user_turns: userTurns,
    fleet: { parent: null, children: [], events: [], tasks: [] },
    warning: null,
  };
  detail.health = computeSessionHealth(detail);
  detail.note_meta = getSessionNote(prefixedId);
  return detail;
}

export function parseJsonlSessionFile(filePath, sourceId = 'jsonl', statOverride = null) {
  let st = statOverride;
  if (!st) {
    try { st = fs.statSync(filePath); } catch { return null; }
  }
  const cacheKey = `${sourceId}|${filePath}|${st.size}|${Math.round(st.mtimeMs)}`;
  if (parseCache.has(cacheKey)) return parseCache.get(cacheKey);
  const parsed = parseCoreTranscript(filePath, sourceId, st, { detailed: false });
  cacheSet(cacheKey, parsed);
  return parsed;
}

export function readJsonlSessionDetail(filePath, sourceId = 'jsonl') {
  return parseCoreTranscript(filePath, sourceId, null, { detailed: true });
}

export function createJsonlAgentAdapter({ id, name, rootDir, exts = ['.jsonl'] }) {
  return {
    id,
    name,
    kind: exts.includes('.json') ? 'json-ro' : 'jsonl-ro',
    primary: false,
    detect() {
      const files = collectSessionFiles(rootDir, { exts, maxFiles: 200 });
      return {
        available: files.length > 0,
        rootPath: rootDir,
        sessionCount: files.length,
        note: files.length > 0 ? `Read-only parser active (${files.length} files)` : 'Not detected on this machine',
      };
    },
    listSessions({ cutoffSec = 0, limit = 80 } = {}) {
      const files = collectSessionFiles(rootDir, { exts, maxFiles: Math.max(limit * 2, 120) });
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
    readDetail(rawId) {
      const files = collectSessionFiles(rootDir, { exts, maxFiles: 200 });
      for (const f of files) {
        const summary = parseJsonlSessionFile(f.path, id, f);
        if (summary && (summary.raw_id === rawId || summary.conversation_id === `${id}:${rawId}`)) {
          return readJsonlSessionDetail(f.path, id);
        }
      }
      return null;
    },
  };
}

export function createDefaultExternalAdapters(homeDir = os.homedir()) {
  return [
    createJsonlAgentAdapter({
      id: 'claude-code',
      name: 'Claude Code (JSONL)',
      rootDir: path.join(homeDir, '.claude', 'projects'),
      exts: ['.jsonl'],
    }),
    createJsonlAgentAdapter({
      id: 'codex',
      name: 'OpenAI Codex CLI (JSONL)',
      rootDir: path.join(homeDir, '.codex', 'sessions'),
      exts: ['.jsonl'],
    }),
    createJsonlAgentAdapter({
      id: 'gemini-cli',
      name: 'Gemini CLI (JSON/JSONL)',
      rootDir: path.join(homeDir, '.gemini', 'tmp'),
      exts: ['.json', '.jsonl'],
    }),
  ];
}
